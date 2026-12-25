import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongoose";
import User from "@/models/User";
import Wallet from "@/models/Wallet";
import Transaction from "@/models/Transaction";
import SavingsPlan from "@/models/SavingsPlan";
import { getExchangeRates, convertCurrency, getCurrencyDisplayCode } from "@/lib/currency";
import { getCurrencyDecimals } from "@/lib/savingsPlanUtils";
import { computeSavingsPlanState } from "../../route";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectDB();
  const userEmail = session.user.email.toLowerCase().trim();
  const user = (await User.findOne({ email: userEmail })
    .select("_id email baseCurrency")
    .lean()) as { _id: mongoose.Types.ObjectId; email: string; baseCurrency?: string } | null;

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { spendRecordId } = body;

    if (!spendRecordId || !mongoose.Types.ObjectId.isValid(String(spendRecordId))) {
      return NextResponse.json({ error: "Valid spendRecordId is required." }, { status: 400 });
    }

    const planDoc = await SavingsPlan.findOne({ userId: user._id });
    if (!planDoc) {
      return NextResponse.json({ error: "Savings Plan not found." }, { status: 404 });
    }

    const record = (planDoc.spendRecords || []).find(
      (r) => String(r._id) === String(spendRecordId)
    );
    if (!record) {
      return NextResponse.json({ error: "Spend record not found." }, { status: 404 });
    }
    if (record.revertedAt) {
      return NextResponse.json({ error: "This spend has already been undone." }, { status: 400 });
    }

    const planCurrency = planDoc.currency || "TWD";
    const displayCode = getCurrencyDisplayCode(planCurrency);
    const decimals = getCurrencyDecimals(planCurrency);
    const factor = Math.pow(10, decimals);
    const roundVal = (n: number) => Math.round(n * factor) / factor;

    let txDeleted = false;
    let walletRefunded = false;

    // Only refund wallet if the linked transaction still exists (prevents double-refund
    // if the user already manually deleted the transaction from Transaction History).
    if (record.transactionId) {
      const tx = await Transaction.findOne({ _id: record.transactionId, userId: user._id });
      if (tx) {
        if (tx.walletId) {
          const wallet = await Wallet.findById(tx.walletId).select("currency").lean();
          if (wallet) {
            const rates = await getExchangeRates("USD");
            const walletCurrency = (wallet as { currency?: string }).currency || "IDR";
            const refundAmt = convertCurrency(
              tx.amount,
              tx.currency || walletCurrency,
              walletCurrency,
              rates
            );
            await Wallet.findByIdAndUpdate(tx.walletId, {
              $inc: { balance: refundAmt },
            });
            walletRefunded = true;
          }
        }
        await Transaction.deleteOne({ _id: tx._id });
        txDeleted = true;
      }
    }

    // Reverse spentAmount on linked claimable (if still exists)
    if (record.claimableId) {
      const claimable = (planDoc.claimedAllocations || []).find(
        (c) => String(c._id) === String(record.claimableId)
      );
      if (claimable) {
        claimable.spentAmount = roundVal(Math.max(0, (claimable.spentAmount || 0) - record.amount));
      }
    }

    // Reverse spentAmount on linked allocation (if still exists)
    if (record.allocationId) {
      const sub = (planDoc.allocations || []).find(
        (a) => String(a._id) === String(record.allocationId)
      );
      if (sub) {
        sub.spentAmount = roundVal(Math.max(0, (sub.spentAmount || 0) - record.amount));
      }
    }

    record.revertedAt = new Date();

    const refundNote = walletRefunded
      ? `refunded ${record.convertedWalletAmount.toLocaleString()} ${getCurrencyDisplayCode(record.walletCurrency)} to ${record.walletName} & removed transaction`
      : txDeleted
      ? "removed linked transaction"
      : "linked transaction was already deleted (no double refund)";

    planDoc.activityLogs.unshift({
      _id: new mongoose.Types.ObjectId(),
      type: "UNDO_SPEND",
      title: `Undid spend: ${record.allocationName}`,
      message: `Reverted ${record.amount.toLocaleString()} ${displayCode} spend from "${record.allocationName}" — ${refundNote}.`,
      amount: record.amount,
      walletId: record.walletId,
      walletName: record.walletName,
      createdAt: new Date(),
    });
    if (planDoc.activityLogs.length > 100) {
      planDoc.activityLogs = planDoc.activityLogs.slice(0, 100);
    }

    await planDoc.save();

    const updatedState = await computeSavingsPlanState(user._id, planCurrency);
    return NextResponse.json({
      success: true,
      txDeleted,
      walletRefunded,
      ...updatedState,
    });
  } catch (error) {
    console.error("[savings-plan/spend/undo POST] Error:", error);
    return NextResponse.json({ error: "Failed to undo savings goal spend" }, { status: 500 });
  }
}
