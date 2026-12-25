import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongoose";
import User from "@/models/User";
import Wallet from "@/models/Wallet";
import Transaction from "@/models/Transaction";
import SavingsPlan from "@/models/SavingsPlan";
import { getExchangeRates, convertCurrency, convertToIDR, getCurrencyDisplayCode } from "@/lib/currency";
import { getUserWalletPermissions } from "@/lib/walletPermissions";
import { getCurrencyDecimals } from "@/lib/savingsPlanUtils";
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
    const { allocationId, claimableId, amount, walletId, category, subCategory, note } = body;

    const hasAllocationId = Boolean(allocationId && mongoose.Types.ObjectId.isValid(String(allocationId)));
    const hasClaimableId = Boolean(claimableId && mongoose.Types.ObjectId.isValid(String(claimableId)));

    if (!hasAllocationId && !hasClaimableId) {
      return NextResponse.json(
        { error: "Valid allocationId or claimableId is required." },
        { status: 400 }
      );
    }

    if (!walletId || !mongoose.Types.ObjectId.isValid(String(walletId))) {
      return NextResponse.json(
        { error: "Please select a wallet from your Savings Plan to deduct from." },
        { status: 400 }
      );
    }

    const spendAmountRaw = Number(amount);
    if (!Number.isFinite(spendAmountRaw) || spendAmountRaw <= 0) {
      return NextResponse.json({ error: "Spend amount must be greater than 0." }, { status: 400 });
    }

    const state = await computeSavingsPlanState(user._id, "TWD");
    if (!state.hasPlan || !state.plan || !state.allocationResult) {
      return NextResponse.json({ error: "Savings Plan not found." }, { status: 404 });
    }

    const planCurrency = state.plan.currency || "TWD";
    const displayCode = getCurrencyDisplayCode(planCurrency);
    const decimals = getCurrencyDecimals(planCurrency);
    const factor = Math.pow(10, decimals);
    const roundVal = (n: number) => Math.round(n * factor) / factor;
    const spendAmount = roundVal(spendAmountRaw);

    // Enforce wallet is within the Savings Plan scope
    const includedIds = state.plan.includedWalletIds || [];
    if (includedIds.length > 0 && !includedIds.includes(String(walletId))) {
      return NextResponse.json(
        { error: "Selected wallet is not included in your Savings Plan." },
        { status: 400 }
      );
    }

    const wallet = await Wallet.findOne({
      _id: walletId,
      archived: { $ne: true },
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

    const planDoc = await SavingsPlan.findOne({ userId: user._id });
    if (!planDoc) {
      return NextResponse.json({ error: "Savings Plan not found." }, { status: 404 });
    }

    let targetName = "";
    let availableToSpend = 0;
    let resolvedAllocationId: mongoose.Types.ObjectId | undefined;
    let resolvedClaimableId: mongoose.Types.ObjectId | undefined;

    if (hasClaimableId) {
      const claimable = (planDoc.claimedAllocations || []).find(
        (c) => String(c._id) === String(claimableId)
      );
      if (!claimable) {
        return NextResponse.json({ error: "Claimable goal not found." }, { status: 404 });
      }
      targetName = claimable.name;
      availableToSpend = roundVal(Math.max(0, claimable.amount - (claimable.spentAmount || 0)));
      resolvedClaimableId = claimable._id;
      resolvedAllocationId = claimable.allocationId;
    } else {
      const alloc = state.allocationResult.allocations.find(
        (a) => a.id === String(allocationId)
      );
      if (!alloc) {
        return NextResponse.json({ error: "Goal allocation not found." }, { status: 404 });
      }
      // Prevent spending directly from Goals tab if already locked in Claimables
      const lockedEntry = (planDoc.claimedAllocations || []).find(
        (c) =>
          c.allocationId &&
          String(c.allocationId) === alloc.id &&
          c.amount - (c.spentAmount || 0) > 0
      );
      if (lockedEntry) {
        return NextResponse.json(
          { error: `"${alloc.name}" is locked in Claimables. Please redeem it from the Claim tab.` },
          { status: 400 }
        );
      }
      targetName = alloc.name;
      availableToSpend = roundVal(alloc.remainingSpendable);
      resolvedAllocationId = new mongoose.Types.ObjectId(alloc.id);
    }

    if (availableToSpend <= 0) {
      return NextResponse.json(
        { error: `"${targetName}" has no saved balance available to spend yet.` },
        { status: 400 }
      );
    }

    if (spendAmount > availableToSpend + 1e-6) {
      return NextResponse.json(
        {
          error: `Spend amount cannot exceed available balance (${availableToSpend.toLocaleString()} ${displayCode}).`,
        },
        { status: 400 }
      );
    }

    const rates = await getExchangeRates("IDR");
    const walletCurrency = wallet.currency || "IDR";
    const convertedWalletAmount =
      planCurrency === walletCurrency
        ? spendAmount
        : Math.round(convertCurrency(spendAmount, planCurrency, walletCurrency, rates) * 100) / 100;

    const txCategory =
      typeof category === "string" && category.trim() ? category.trim() : "other_expense";
    const txSubCategory =
      typeof subCategory === "string" && subCategory.trim() ? subCategory.trim() : undefined;
    const cleanNote = typeof note === "string" && note.trim() ? note.trim().slice(0, 100) : "";

    const spendRecordId = new mongoose.Types.ObjectId();

    await Wallet.findByIdAndUpdate(wallet._id, {
      $inc: { balance: -convertedWalletAmount },
    });

    const tx = await Transaction.create({
      userId: user._id,
      type: "EXPENSE",
      title: cleanNote || `${targetName} (From Savings)`,
      description: cleanNote
        ? `${cleanNote} — Spent from savings goal "${targetName}"`
        : `Spent from savings goal "${targetName}"`,
      amount: convertedWalletAmount,
      currency: walletCurrency,
      convertedAmountIDR: convertToIDR(convertedWalletAmount, walletCurrency, rates),
      category: txCategory,
      subCategory: txSubCategory,
      walletId: wallet._id,
      date: new Date(),
      excludeFromReport: true,
      isFromSavingsGoal: true,
      savingsGoalName: targetName,
      savingsPlanSpendId: spendRecordId,
    });

    if (resolvedClaimableId) {
      const claimable = (planDoc.claimedAllocations || []).find(
        (c) => String(c._id) === String(resolvedClaimableId)
      );
      if (claimable) {
        claimable.spentAmount = roundVal(
          Math.min(claimable.amount, (claimable.spentAmount || 0) + spendAmount)
        );
      }
    }

    if (resolvedAllocationId) {
      const sub = planDoc.allocations.find(
        (a) => String(a._id) === String(resolvedAllocationId)
      );
      if (sub) {
        sub.spentAmount = roundVal(
          Math.min(sub.targetAmount, (sub.spentAmount || 0) + spendAmount)
        );
      }
    }

    const remainingAfter = roundVal(Math.max(0, availableToSpend - spendAmount));
    planDoc.spendRecords.unshift({
      _id: spendRecordId,
      allocationId: resolvedAllocationId,
      allocationName: targetName,
      claimableId: resolvedClaimableId,
      amount: spendAmount,
      convertedWalletAmount,
      walletId: wallet._id,
      walletName: wallet.name,
      walletCurrency,
      transactionId: tx._id,
      category: txCategory,
      subCategory: txSubCategory,
      note: cleanNote || undefined,
      spentAt: new Date(),
    });
    if (planDoc.spendRecords.length > 100) {
      planDoc.spendRecords = planDoc.spendRecords.slice(0, 100);
    }

    planDoc.activityLogs.unshift({
      _id: new mongoose.Types.ObjectId(),
      type: resolvedClaimableId ? "SPEND_CLAIMABLE" : "ALLOCATION_SPEND",
      title: `Spent from ${targetName}`,
      message: `Spent ${spendAmount.toLocaleString()} ${displayCode} from "${targetName}" via ${wallet.name} (${remainingAfter.toLocaleString()} ${displayCode} left to spend).`,
      amount: spendAmount,
      previousAmount: availableToSpend,
      newAmount: remainingAfter,
      walletId: wallet._id,
      walletName: wallet.name,
      createdAt: new Date(),
    });
    if (planDoc.activityLogs.length > 100) {
      planDoc.activityLogs = planDoc.activityLogs.slice(0, 100);
    }

    await planDoc.save();

    let savingsNotice: string | undefined;
    const drawdown = await enforceLockedSavingsDrawdown(user._id, {
      reason: `spending from "${targetName}"`,
      walletId: wallet._id,
      walletName: wallet.name,
    }).catch(() => null);
    if (drawdown?.drawdownOccurred && drawdown.notice) {
      savingsNotice = drawdown.notice;
    }

    const updatedState = await computeSavingsPlanState(user._id, planCurrency);
    return NextResponse.json({
      success: true,
      transactionId: String(tx._id),
      spendRecordId: String(spendRecordId),
      ...(savingsNotice ? { savingsNotice } : {}),
      ...updatedState,
    });
  } catch (error) {
    console.error("[savings-plan/spend POST] Error:", error);
    return NextResponse.json({ error: "Failed to spend from savings goal" }, { status: 500 });
  }
}
