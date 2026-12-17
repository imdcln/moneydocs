import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongoose";
import User from "@/models/User";
import Wallet from "@/models/Wallet";
import Transaction from "@/models/Transaction";
import SavingsPlan from "@/models/SavingsPlan";
import { getExchangeRates, convertCurrency } from "@/lib/currency";
import { getUserWalletPermissions } from "@/lib/walletPermissions";
import { enforceLockedSavingsDrawdown } from "@/lib/savingsDrawdown";
import { computeSavingsPlanState } from "../route";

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
    const { allocationId, amount, walletId, note } = body;

    if (!allocationId || !mongoose.Types.ObjectId.isValid(String(allocationId))) {
      return NextResponse.json({ error: "Valid allocationId is required." }, { status: 400 });
    }

    const spendAmount = Number(amount);
    if (!Number.isFinite(spendAmount) || spendAmount <= 0) {
      return NextResponse.json({ error: "Spend amount must be greater than 0." }, { status: 400 });
    }

    const state = await computeSavingsPlanState(user._id, "TWD");
    if (!state.hasPlan || !state.plan || !state.allocationResult) {
      return NextResponse.json({ error: "Savings Plan not found." }, { status: 404 });
    }

    const alloc = state.allocationResult.allocations.find((a) => a.id === String(allocationId));
    if (!alloc) {
      return NextResponse.json({ error: "Allocation item not found." }, { status: 404 });
    }

    if (alloc.remainingSpendable <= 0) {
      return NextResponse.json(
        { error: `"${alloc.name}" has no remaining fulfilled balance to spend.` },
        { status: 400 }
      );
    }

    if (spendAmount > alloc.remainingSpendable + 1e-6) {
      return NextResponse.json(
        {
          error: `Spend amount cannot exceed remaining balance (${alloc.remainingSpendable} ${state.plan.currency}).`,
        },
        { status: 400 }
      );
    }

    const planCurrency = state.plan.currency || "TWD";
    let spentWalletName: string | undefined;
    let spentWalletObjectId: mongoose.Types.ObjectId | undefined;

    // Optional: deduct from a selected wallet and record an excluded expense so upcoming targets stay unaffected
    if (walletId && mongoose.Types.ObjectId.isValid(String(walletId))) {
      const wallet = await Wallet.findOne({
        _id: walletId,
        $or: [
          { userId: user._id },
          { sharedWith: { $elemMatch: { email: userEmail, status: "ACCEPTED" } } },
        ],
      });
      if (!wallet) {
        return NextResponse.json({ error: "Selected wallet not found." }, { status: 404 });
      }
      const isOwner = String(wallet.userId) === String(user._id);
      if (!isOwner) {
        const perms = getUserWalletPermissions(wallet as any, userEmail, String(user._id));
        if (!perms.transactions.create) {
          return NextResponse.json(
            { error: "You do not have permission to record spending in this shared wallet." },
            { status: 403 }
          );
        }
      }

      const rates = await getExchangeRates("IDR");
      const walletCurrency = wallet.currency || "IDR";
      const convertedWalletAmount =
        planCurrency === walletCurrency
          ? spendAmount
          : Math.round(convertCurrency(spendAmount, planCurrency, walletCurrency, rates) * 100) / 100;

      await Wallet.findByIdAndUpdate(wallet._id, {
        $inc: { balance: -convertedWalletAmount },
      });

      const idrRates = await getExchangeRates("IDR");
      const convertedIDR = convertCurrency(spendAmount, planCurrency, "IDR", idrRates);

      await Transaction.create({
        userId: user._id,
        type: "EXPENSE",
        title: typeof note === "string" && note.trim() ? note.trim().slice(0, 100) : `Redeemed: ${alloc.name}`,
        description: `Redeemed from fulfilled allocation "${alloc.name}"`,
        amount: spendAmount,
        currency: planCurrency,
        convertedAmountIDR: convertedIDR,
        category: "other_expense",
        walletId: wallet._id,
        date: new Date(),
        excludeFromReport: true,
      });

      spentWalletName = wallet.name;
      spentWalletObjectId = wallet._id;
    }

    const planDoc = await SavingsPlan.findOne({ userId: user._id });
    if (planDoc) {
      const sub = planDoc.allocations.find((a) => String(a._id) === String(allocationId));
      if (sub) {
        sub.spentAmount = Math.min(sub.targetAmount, (sub.spentAmount || 0) + spendAmount);
      }

      const remainingAfter = Math.max(0, alloc.remainingSpendable - spendAmount);
      planDoc.activityLogs.unshift({
        _id: new mongoose.Types.ObjectId(),
        type: "ALLOCATION_SPEND",
        title: `Spent from ${alloc.name}`,
        message: `Used ${spendAmount.toLocaleString()} ${planCurrency} from "${alloc.name}" (${remainingAfter.toLocaleString()} ${planCurrency} remaining${spentWalletName ? `, via ${spentWalletName}` : ""}).`,
        amount: spendAmount,
        previousAmount: alloc.remainingSpendable,
        newAmount: remainingAfter,
        walletId: spentWalletObjectId,
        walletName: spentWalletName,
        createdAt: new Date(),
      });
      if (planDoc.activityLogs.length > 100) {
        planDoc.activityLogs = planDoc.activityLogs.slice(0, 100);
      }
      await planDoc.save();
    }

    let savingsNotice: string | undefined;
    if (spentWalletObjectId) {
      const drawdown = await enforceLockedSavingsDrawdown(user._id, {
        reason: `spending from "${alloc.name}"`,
        walletId: spentWalletObjectId,
        walletName: spentWalletName,
      }).catch(() => null);
      if (drawdown?.drawdownOccurred && drawdown.notice) {
        savingsNotice = drawdown.notice;
      }
    }

    const updatedState = await computeSavingsPlanState(user._id, planCurrency);
    return NextResponse.json({
      success: true,
      ...(savingsNotice ? { savingsNotice } : {}),
      ...updatedState,
    });
  } catch (error) {
    console.error("[savings-plan/spend POST] Error:", error);
    return NextResponse.json({ error: "Failed to spend from allocation" }, { status: 500 });
  }
}
