import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongoose";
import Wallet from "@/models/Wallet";
import Transaction from "@/models/Transaction";
import BalanceAdjustment from "@/models/BalanceAdjustment";
import User from "@/models/User";
import SavingsPlan from "@/models/SavingsPlan";
import { getExchangeRates, convertCurrency } from "@/lib/currency";
import { enforceLockedSavingsDrawdown, appendSavingsActivityLog } from "@/lib/savingsDrawdown";

async function getUserId(): Promise<string | null> {
  const session = await auth();
  if (!session?.user?.email) return null;
  await connectDB();
  const user = (await User.findOne({ email: session.user.email }).lean()) as {
    _id: { toString(): string };
  } | null;
  return user ? String(user._id) : null;
}

export async function POST(req: NextRequest) {
  const userId = await getUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { fromWalletId, toWalletId, amount, note, excludeFromReport } = body;

  if (!fromWalletId || !toWalletId || !amount) {
    return NextResponse.json(
      { error: "fromWalletId, toWalletId, and amount are required" },
      { status: 400 }
    );
  }

  if (fromWalletId === toWalletId) {
    return NextResponse.json({ error: "Cannot transfer to the same wallet" }, { status: 400 });
  }

  const numAmount = Number(amount);
  if (isNaN(numAmount) || !isFinite(numAmount) || numAmount <= 0) {
    return NextResponse.json({ error: "Valid positive amount required" }, { status: 400 });
  }

  await connectDB();

  const [fromWallet, toWallet] = await Promise.all([
    Wallet.findOne({ _id: fromWalletId, userId }),
    Wallet.findOne({ _id: toWalletId, userId }),
  ]);

  if (!fromWallet || !toWallet) {
    return NextResponse.json({ error: "One or both wallets not found" }, { status: 404 });
  }

  // Calculate currency converted amount for destination wallet if currencies differ
  let destinationAmount = numAmount;
  if (fromWallet.currency !== toWallet.currency) {
    const rates = await getExchangeRates("IDR");
    destinationAmount = convertCurrency(numAmount, fromWallet.currency, toWallet.currency, rates);
  }

  // Deduct from source and add to destination
  const ops: Promise<unknown>[] = [
    Wallet.findByIdAndUpdate(fromWalletId, { $inc: { balance: -numAmount } }),
    Wallet.findByIdAndUpdate(toWalletId, { $inc: { balance: destinationAmount } }),
  ];

  // Create transaction records excluded from income/expense reports so cashflow totals stay accurate.
  // When excludeFromReport is true, record non-transaction balance deltas instead so history stays exact without ghost transactions.
  if (!Boolean(excludeFromReport)) {
    ops.push(
      Transaction.create({
        userId,
        type: "EXPENSE",
        title: note?.trim() || `Transfer to ${toWallet.name}`,
        amount: numAmount,
        currency: fromWallet.currency,
        convertedAmountIDR: numAmount,
        category: "other_expense",
        walletId: fromWallet._id,
        date: new Date(),
        description: `Internal transfer to ${toWallet.name}`,
        excludeFromReport: true,
      }),
      Transaction.create({
        userId,
        type: "INCOME",
        title: note?.trim() || `Transfer from ${fromWallet.name}`,
        amount: destinationAmount,
        currency: toWallet.currency,
        convertedAmountIDR: destinationAmount,
        category: "other_income",
        walletId: toWallet._id,
        date: new Date(),
        description: `Internal transfer from ${fromWallet.name}`,
        excludeFromReport: true,
      })
    );
  } else {
    const transferTime = new Date();
    const fromPrev = fromWallet.balance || 0;
    const toPrev = toWallet.balance || 0;
    const cleanNote = note?.trim();
    ops.push(
      BalanceAdjustment.create({
        userId,
        walletId: fromWallet._id,
        walletName: fromWallet.name,
        currency: fromWallet.currency,
        previousBalance: fromPrev,
        newBalance: fromPrev - numAmount,
        delta: -numAmount,
        note: cleanNote || `Transfer to ${toWallet.name}`,
        source: "TRANSFER",
        createdAt: transferTime,
        updatedAt: transferTime,
      }),
      BalanceAdjustment.create({
        userId,
        walletId: toWallet._id,
        walletName: toWallet.name,
        currency: toWallet.currency,
        previousBalance: toPrev,
        newBalance: toPrev + destinationAmount,
        delta: destinationAmount,
        note: cleanNote || `Transfer from ${fromWallet.name}`,
        source: "TRANSFER",
        createdAt: transferTime,
        updatedAt: transferTime,
      })
    );
  }

  await Promise.all(ops);

  // Check Savings Plan scope overlap & enforce Option A Auto-Drawdown
  let savingsNotice: string | undefined;
  const planDoc = await SavingsPlan.findOne({ userId }).select("includedWalletIds").lean();
  if (planDoc) {
    const scopeIds = (planDoc.includedWalletIds || []).map((id) => String(id));
    const isAllWallets = scopeIds.length === 0;
    const fromInScope = isAllWallets || scopeIds.includes(String(fromWallet._id));
    const toInScope = isAllWallets || scopeIds.includes(String(toWallet._id));

    if (fromInScope && !toInScope) {
      await appendSavingsActivityLog(userId, {
        type: "TRANSFER_OUT_SCOPE",
        title: `Out-of-scope transfer: ${fromWallet.name} → ${toWallet.name}`,
        message: `Transferred ${numAmount.toLocaleString()} ${fromWallet.currency} from in-scope wallet "${fromWallet.name}" to out-of-scope wallet "${toWallet.name}".`,
        amount: numAmount,
        walletId: fromWallet._id,
        walletName: fromWallet.name,
      }).catch(() => {});
    } else if (!fromInScope && toInScope) {
      await appendSavingsActivityLog(userId, {
        type: "TRANSFER_IN_SCOPE",
        title: `In-scope transfer: ${fromWallet.name} → ${toWallet.name}`,
        message: `Transferred ${destinationAmount.toLocaleString()} ${toWallet.currency} into in-scope wallet "${toWallet.name}".`,
        amount: destinationAmount,
        walletId: toWallet._id,
        walletName: toWallet.name,
      }).catch(() => {});
    }

    const drawdown = await enforceLockedSavingsDrawdown(userId, {
      reason: `transfer from ${fromWallet.name} to ${toWallet.name}`,
      walletId: fromWallet._id,
      walletName: fromWallet.name,
    }).catch(() => null);
    if (drawdown?.drawdownOccurred && drawdown.notice) {
      savingsNotice = drawdown.notice;
    }
  }

  return NextResponse.json({
    success: true,
    fromWalletId,
    toWalletId,
    amount: numAmount,
    ...(savingsNotice ? { savingsNotice } : {}),
  });
}
