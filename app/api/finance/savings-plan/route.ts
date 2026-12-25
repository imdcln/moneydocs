import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongoose";
import User from "@/models/User";
import Wallet from "@/models/Wallet";
import Transaction from "@/models/Transaction";
import Budget from "@/models/Budget";
import SavingsPlan from "@/models/SavingsPlan";
import { getExchangeRates, convertCurrency, convertToIDR, getCurrencyDisplayCode } from "@/lib/currency";
import { type BudgetPeriodType } from "@/lib/budgetUtils";
import {
  resolveSavingsPeriodRange,
  evaluateSavingsSurplus,
  allocateSavingsByPriority,
  getCurrencyDecimals,
  validateRankPercentages,
  compactPriorityRanks,
  type SavingsAllocationInput,
  type SavingsTriggerMode,
} from "@/lib/savingsPlanUtils";
import { computeTotalScopedBalance, resolveSafetyFloorMode, type SafetyFloorMode } from "@/lib/savingsDrawdown";

async function getAuthenticatedUser() {
  const session = await auth();
  if (!session?.user?.email) return null;
  await connectDB();
  const user = (await User.findOne({ email: session.user.email.toLowerCase().trim() })
    .select("_id email baseCurrency")
    .lean()) as { _id: mongoose.Types.ObjectId; email: string; baseCurrency?: string } | null;
  return user;
}

export async function computeSavingsPlanState(
  userId: mongoose.Types.ObjectId,
  defaultCurrency = "TWD"
) {
  let planDoc = await SavingsPlan.findOne({ userId }).lean();

  if (!planDoc) {
    return {
      hasPlan: false,
      defaultCurrency: defaultCurrency || "TWD",
      plan: null,
      period: null,
      evaluation: null,
      budgetComparison: null,
      allocationResult: null,
      overallTransferStatus: null,
      drawdownNotice: null,
    };
  }

  const userDoc = (await User.findById(userId).select("email").lean()) as { email?: string } | null;
  const planCurrencyInit = planDoc.currency || defaultCurrency || "TWD";
  const includedWalletObjectIds = (planDoc.includedWalletIds || [])
    .map((id) => String(id))
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  const totalScopedBalance = await computeTotalScopedBalance(
    userId,
    userDoc?.email,
    includedWalletObjectIds,
    planCurrencyInit
  );

  const now = new Date();
  const currentPeriod = resolveSavingsPeriodRange(
    (planDoc.periodType || "MONTH") as BudgetPeriodType,
    planDoc.startDate ? new Date(planDoc.startDate).toISOString() : null,
    planDoc.endDate ? new Date(planDoc.endDate).toISOString() : null,
    now
  );

  // Archive elapsed period(s) into periodHistory when a period has passed
  const claimedTotalForArchive = (planDoc.claimedAllocations || []).reduce(
    (sum, c) => sum + Math.max(0, (c.amount || 0) - (c.spentAmount || 0)),
    0
  );

  if (!planDoc.activePeriodStart || !planDoc.activePeriodEnd) {
    await SavingsPlan.updateOne(
      { _id: planDoc._id },
      {
        $set: {
          activePeriodStart: currentPeriod.startDate,
          activePeriodEnd: currentPeriod.endDate,
          triggerMode: "MINIMUM_BALANCE",
        },
      }
    );
  } else if (now.getTime() > new Date(planDoc.activePeriodEnd).getTime()) {
    const newArchives: Array<Record<string, unknown>> = [];
    const newLogs: Array<Record<string, unknown>> = [];
    let cursor = new Date(planDoc.activePeriodStart);
    let safetyCounter = 0;

    while (safetyCounter < 12) {
      const elapsed = resolveSavingsPeriodRange(
        (planDoc.periodType || "MONTH") as BudgetPeriodType,
        planDoc.startDate ? new Date(planDoc.startDate).toISOString() : null,
        planDoc.endDate ? new Date(planDoc.endDate).toISOString() : null,
        cursor
      );
      if (elapsed.endDate.getTime() >= currentPeriod.startDate.getTime()) {
        break;
      }

      const evalSnap = evaluateSavingsSurplus({
        triggerMode: "MINIMUM_BALANCE",
        cumulativeIncome: 0,
        cumulativeExpenses: 0,
        totalScopedBalance,
        claimedSavingsTotal: claimedTotalForArchive,
        minimumBalanceThreshold: planDoc.minimumBalanceThreshold ?? 0,
        manualSavingsOffset: planDoc.manualSavingsOffset ?? 0,
        surplusTriggerThreshold: planDoc.surplusTriggerThreshold ?? 0,
        targetAmount: planDoc.targetAmount || 5000,
        currency: planCurrencyInit,
      });

      const allocSnapResult = allocateSavingsByPriority(
        evalSnap.availableSavings,
        (planDoc.allocations || []).map((a, idx) => ({
          _id: String(a._id),
          name: a.name,
          targetAmount: a.targetAmount,
          priorityRank: a.priorityRank,
          percentage: a.percentage,
          order: a.order ?? idx,
          transferredAmount: a.transferredAmount ?? 0,
          spentAmount: a.spentAmount ?? 0,
        })),
        planCurrencyInit
      );

      const claimedIds = new Set(
        (planDoc.claimedAllocations || [])
          .filter((c) => c.allocationId)
          .map((c) => String(c.allocationId))
      );

      newArchives.push({
        _id: new mongoose.Types.ObjectId(),
        periodType: (planDoc.periodType || "MONTH") as BudgetPeriodType,
        periodLabel: elapsed.label,
        startDate: elapsed.startDate,
        endDate: elapsed.endDate,
        targetAmount: planDoc.targetAmount || 5000,
        savedAmount: evalSnap.planSavedAmount,
        minimumBalanceThreshold: evalSnap.effectiveBalanceGate,
        totalScopedBalance,
        currency: planCurrencyInit,
        isTargetReached: evalSnap.isPlanTargetReached,
        allocationsSnapshot: allocSnapResult.allocations.map((a) => ({
          name: a.name,
          targetAmount: a.effectiveTargetAmount,
          allocatedAmount: a.allocatedAmount,
          isTargetReached: a.isTargetReached,
          claimed: claimedIds.has(a.id),
        })),
        archivedAt: new Date(),
      });

      newLogs.push({
        _id: new mongoose.Types.ObjectId(),
        type: "PERIOD_ARCHIVED",
        title: "Period recap archived",
        message: `Archived ${elapsed.label} (${evalSnap.planSavedAmount.toLocaleString()} / ${(planDoc.targetAmount || 5000).toLocaleString()} ${getCurrencyDisplayCode(planCurrencyInit)}).`,
        amount: evalSnap.planSavedAmount,
        createdAt: new Date(),
      });

      cursor = new Date(elapsed.endDate.getTime() + 1000);
      safetyCounter += 1;
    }

    if (newArchives.length > 0) {
      await SavingsPlan.updateOne(
        { _id: planDoc._id },
        {
          $set: {
            activePeriodStart: currentPeriod.startDate,
            activePeriodEnd: currentPeriod.endDate,
          },
          $push: {
            periodHistory: {
              $each: newArchives.reverse(),
              $position: 0,
              $slice: 60,
            },
            activityLogs: {
              $each: newLogs.reverse(),
              $position: 0,
              $slice: 100,
            },
          },
        }
      );
      const refreshed = await SavingsPlan.findOne({ userId }).lean();
      if (refreshed) planDoc = refreshed;
    }
  }

  const plan = {
    _id: String(planDoc._id),
    name: planDoc.name || "Savings Plan",
    targetAmount: planDoc.targetAmount || 5000,
    currency: planDoc.currency || defaultCurrency || "TWD",
    periodType: (planDoc.periodType || "MONTH") as BudgetPeriodType,
    startDate: planDoc.startDate ? new Date(planDoc.startDate).toISOString() : null,
    endDate: planDoc.endDate ? new Date(planDoc.endDate).toISOString() : null,
    triggerMode: "MINIMUM_BALANCE" as SavingsTriggerMode,
    minimumBalanceThreshold: planDoc.minimumBalanceThreshold ?? 0,
    surplusTriggerThreshold: planDoc.surplusTriggerThreshold ?? 0,
    manualSavingsOffset: planDoc.manualSavingsOffset ?? 0,
    lockedSavings: planDoc.lockedSavings ?? 0,
    settings: (() => {
      const safetyFloorMode = resolveSafetyFloorMode(planDoc.settings);
      return {
        safetyFloorMode,
        preventBelowExpectedBalance: safetyFloorMode === "CONFIRM",
      };
    })(),
    includedWalletIds: includedWalletObjectIds.map((id) => String(id)),
    allocations: (planDoc.allocations || []).map((a, idx) => ({
      _id: String(a._id),
      name: a.name,
      targetAmount: a.targetAmount,
      priorityRank: a.priorityRank,
      percentage: a.percentage,
      order: a.order ?? idx,
      transferredAmount: a.transferredAmount ?? 0,
      spentAmount: a.spentAmount ?? 0,
      lastTransferredAt: a.lastTransferredAt
        ? new Date(a.lastTransferredAt).toISOString()
        : undefined,
      lastTransferredWalletId: a.lastTransferredWalletId
        ? String(a.lastTransferredWalletId)
        : undefined,
    })),
    claimedAllocations: (planDoc.claimedAllocations || []).map((c) => ({
      _id: String(c._id),
      allocationId: c.allocationId ? String(c.allocationId) : undefined,
      name: c.name,
      amount: c.amount,
      spentAmount: c.spentAmount ?? 0,
      remainingAmount: Math.max(0, (c.amount || 0) - (c.spentAmount || 0)),
      periodLabel: c.periodLabel,
      claimedAt: new Date(c.claimedAt).toISOString(),
      note: c.note,
    })),
    periodHistory: (planDoc.periodHistory || []).map((h) => ({
      _id: String(h._id),
      periodType: h.periodType as BudgetPeriodType,
      periodLabel: h.periodLabel,
      startDate: new Date(h.startDate).toISOString(),
      endDate: new Date(h.endDate).toISOString(),
      targetAmount: h.targetAmount,
      savedAmount: h.savedAmount,
      minimumBalanceThreshold: h.minimumBalanceThreshold,
      totalScopedBalance: h.totalScopedBalance,
      currency: h.currency,
      isTargetReached: Boolean(h.isTargetReached),
      allocationsSnapshot: (h.allocationsSnapshot || []).map((s) => ({
        name: s.name,
        targetAmount: s.targetAmount,
        allocatedAmount: s.allocatedAmount,
        isTargetReached: Boolean(s.isTargetReached),
        claimed: Boolean(s.claimed),
      })),
      archivedAt: new Date(h.archivedAt).toISOString(),
    })),
    planTransfers: (planDoc.planTransfers || []).map((t) => ({
      _id: String(t._id),
      allocationId: t.allocationId ? String(t.allocationId) : undefined,
      allocationName: t.allocationName,
      walletId: String(t.walletId),
      walletName: t.walletName,
      amount: t.amount,
      convertedAmount: t.convertedAmount,
      walletCurrency: t.walletCurrency,
      note: t.note,
      transferredAt: new Date(t.transferredAt).toISOString(),
    })),
    spendRecords: (planDoc.spendRecords || []).slice(0, 50).map((r) => ({
      _id: String(r._id),
      allocationId: r.allocationId ? String(r.allocationId) : undefined,
      allocationName: r.allocationName,
      claimableId: r.claimableId ? String(r.claimableId) : undefined,
      amount: r.amount,
      convertedWalletAmount: r.convertedWalletAmount,
      walletId: String(r.walletId),
      walletName: r.walletName,
      walletCurrency: r.walletCurrency,
      transactionId: r.transactionId ? String(r.transactionId) : undefined,
      category: r.category || "other_expense",
      subCategory: r.subCategory,
      note: r.note,
      spentAt: new Date(r.spentAt).toISOString(),
      revertedAt: r.revertedAt ? new Date(r.revertedAt).toISOString() : undefined,
    })),
    activityLogs: (planDoc.activityLogs || []).slice(0, 30).map((log) => ({
      _id: String(log._id),
      type: log.type,
      title: log.title,
      message: log.message,
      amount: log.amount,
      previousAmount: log.previousAmount,
      newAmount: log.newAmount,
      walletId: log.walletId ? String(log.walletId) : undefined,
      walletName: log.walletName,
      createdAt: new Date(log.createdAt).toISOString(),
    })),
  };

  const period = currentPeriod;

  const rates = await getExchangeRates("IDR");
  const planCurrency = plan.currency || "TWD";
  const decimals = getCurrencyDecimals(planCurrency);
  const factor = Math.pow(10, decimals);
  const roundCurrency = (n: number) => Math.round(n * factor) / factor;

  // Fetch cumulative INCOME & EXPENSE transactions in [period.startDate, period.endDate]
  const txQuery: Record<string, unknown> = {
    userId,
    type: { $in: ["INCOME", "EXPENSE"] },
    excludeFromReport: { $ne: true },
    date: { $gte: period.startDate, $lte: period.endDate },
  };
  if (includedWalletObjectIds.length > 0) {
    txQuery.walletId = { $in: includedWalletObjectIds };
  }

  const transactions = await Transaction.find(txQuery)
    .select("type amount currency category subCategory walletId date createdAt")
    .sort({ date: 1, createdAt: 1, _id: 1 })
    .lean();

  let cumulativeIncome = 0;
  let cumulativeExpenses = 0;
  let runningNet = 0;
  let peakNetSurplus = 0;

  for (const tx of transactions) {
    const converted = convertCurrency(
      tx.amount || 0,
      tx.currency || "IDR",
      planCurrency,
      rates
    );
    if (tx.type === "INCOME") {
      cumulativeIncome += converted;
      runningNet += converted;
    } else if (tx.type === "EXPENSE") {
      cumulativeExpenses += converted;
      runningNet -= converted;
    }
    if (runningNet > peakNetSurplus) {
      peakNetSurplus = runningNet;
    }
  }

  // Fetch Budgets overlapping the selected time range for Starting vs Ongoing/Remaining comparison
  const budgets = await Budget.find({
    userId,
    $or: [
      {
        startDate: { $lte: period.endDate },
        endDate: { $gte: period.startDate },
      },
      {
        startDate: { $in: [null, undefined] },
      },
    ],
  }).lean();

  // Filter budgets that actually belong to the active period range (and included wallets if scoped)
  const matchingBudgets = budgets.filter((b) => {
    if (includedWalletObjectIds.length > 0) {
      if (!b.walletId) return false;
      const bw = String(b.walletId);
      if (!includedWalletObjectIds.some((id) => String(id) === bw)) return false;
    }
    if (b.startDate && b.endDate) {
      return new Date(b.startDate) <= period.endDate && new Date(b.endDate) >= period.startDate;
    }
    const nowMonthYear = `${period.startDate.getFullYear()}-${String(
      period.startDate.getMonth() + 1
    ).padStart(2, "0")}`;
    return b.monthYear === nowMonthYear;
  });

  const allCatBudgets = matchingBudgets.filter(
    (b) => b.category === "ALL_CATEGORIES" || b.category === "ALL"
  );
  const specificBudgets = matchingBudgets.filter(
    (b) => b.category !== "ALL_CATEGORIES" && b.category !== "ALL"
  );

  const sumBudgetLimits = (list: typeof matchingBudgets) =>
    list.reduce((sum, b) => {
      const bCurr = b.currency || defaultCurrency || "IDR";
      return sum + convertCurrency(b.amountLimit || 0, bCurr, planCurrency, rates);
    }, 0);

  const allCatTotal = sumBudgetLimits(allCatBudgets);
  const specificTotal = sumBudgetLimits(specificBudgets);

  // Avoid double-counting if user has both ALL_CATEGORIES and specific category budgets
  const startingBudget = roundCurrency(
    allCatBudgets.length > 0 ? Math.max(allCatTotal, specificTotal) : specificTotal
  );

  // Compute budget spent from matching expense transactions within the period
  let budgetSpent = 0;
  if (matchingBudgets.length > 0) {
    if (allCatBudgets.length > 0) {
      budgetSpent = cumulativeExpenses;
    } else {
      const expenseTxs = transactions.filter((t) => t.type === "EXPENSE");
      for (const tx of expenseTxs) {
        const matchesAny = specificBudgets.some((b) => {
          if (b.walletId && (!tx.walletId || String(tx.walletId) !== String(b.walletId))) {
            return false;
          }
          const keys =
            Array.isArray(b.categories) && b.categories.length > 0
              ? b.categories
              : b.subCategory
              ? [`${b.category}:${b.subCategory}`]
              : [b.category];
          if (keys.includes("ALL_CATEGORIES")) return true;
          return keys.some((k) => {
            const [p, c] = k.split(":");
            return c ? tx.category === p && tx.subCategory === c : tx.category === p;
          });
        });
        if (matchesAny) {
          budgetSpent += convertCurrency(
            tx.amount || 0,
            tx.currency || "IDR",
            planCurrency,
            rates
          );
        }
      }
    }
  }

  budgetSpent = roundCurrency(budgetSpent);
  const ongoingRemainingBudget = roundCurrency(Math.max(0, startingBudget - budgetSpent));

  const claimedSavingsTotal = roundCurrency(
    (plan.claimedAllocations || []).reduce((sum, c) => sum + Math.max(0, c.remainingAmount), 0)
  );

  const evaluation = evaluateSavingsSurplus({
    triggerMode: "MINIMUM_BALANCE",
    cumulativeIncome,
    cumulativeExpenses,
    totalScopedBalance,
    claimedSavingsTotal,
    minimumBalanceThreshold: plan.minimumBalanceThreshold,
    manualSavingsOffset: plan.manualSavingsOffset,
    targetAmount: plan.targetAmount,
    surplusTriggerThreshold: plan.surplusTriggerThreshold,
    currency: planCurrency,
    peakNetSurplus,
  });

  const allocationResult = allocateSavingsByPriority(
    evaluation.availableSavings,
    plan.allocations,
    planCurrency
  );

  const overallPlanTransfers = plan.planTransfers.filter((t) => !t.allocationId);
  const totalOverallTransferred = overallPlanTransfers.reduce((sum, t) => sum + t.amount, 0);
  const remainingPlanTransferable = evaluation.isPlanTargetReached
    ? Math.max(0, roundCurrency(plan.targetAmount - totalOverallTransferred))
    : 0;

  return {
    hasPlan: Boolean(planDoc),
    plan,
    period: {
      startDate: period.startDate.toISOString(),
      endDate: period.endDate.toISOString(),
      label: period.label,
      totalDays: period.totalDays,
      daysRemaining: period.daysRemaining,
    },
    evaluation,
    budgetComparison: {
      hasBudgets: matchingBudgets.length > 0,
      budgetCount: matchingBudgets.length,
      startingBudget,
      budgetSpent,
      ongoingRemainingBudget,
      daysRemaining: period.daysRemaining,
    },
    allocationResult,
    overallTransferStatus: {
      totalTransferred: roundCurrency(totalOverallTransferred),
      remainingTransferable: remainingPlanTransferable,
      isFullyTransferred: evaluation.isPlanTargetReached && remainingPlanTransferable <= 0,
    },
    drawdownNotice: null,
  };
}

export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const defaultCurr =
      user.baseCurrency === "TWD" || user.baseCurrency === "NTD" ? "TWD" : "TWD";
    const state = await computeSavingsPlanState(user._id, defaultCurr);
    return NextResponse.json(state);
  } catch (error) {
    console.error("[savings-plan GET] Error:", error);
    return NextResponse.json({ error: "Failed to load Savings Plan" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const name = typeof body.name === "string" && body.name.trim() ? body.name.trim().slice(0, 80) : "Savings Plan";
    const targetAmount = Number(body.targetAmount);
    const triggerMode: SavingsTriggerMode = "MINIMUM_BALANCE";
    const minimumBalanceThreshold =
      body.minimumBalanceThreshold !== undefined && body.minimumBalanceThreshold !== null
        ? Number(body.minimumBalanceThreshold)
        : 0;
    const surplusTriggerThreshold =
      body.surplusTriggerThreshold !== undefined && body.surplusTriggerThreshold !== null
        ? Number(body.surplusTriggerThreshold)
        : 0;
    const rawFloorMode = body.settings?.safetyFloorMode;
    const safetyFloorMode: SafetyFloorMode =
      rawFloorMode === "OFF" || rawFloorMode === "WARN" || rawFloorMode === "CONFIRM"
        ? rawFloorMode
        : body.settings?.preventBelowExpectedBalance === true
        ? "CONFIRM"
        : body.settings?.preventBelowExpectedBalance === false
        ? "OFF"
        : "WARN";
    const preventBelowExpectedBalance = safetyFloorMode === "CONFIRM";
    const currency = typeof body.currency === "string" && body.currency.trim() ? body.currency.trim().toUpperCase() : "TWD";
    const validPeriods: BudgetPeriodType[] = ["WEEK", "MONTH", "QUARTER", "YEAR", "CUSTOM"];
    const periodType: BudgetPeriodType = validPeriods.includes(body.periodType)
      ? body.periodType
      : "MONTH";

    if (!Number.isFinite(targetAmount) || targetAmount <= 0) {
      return NextResponse.json(
        { error: "Target savings goal must be greater than 0." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(surplusTriggerThreshold) || surplusTriggerThreshold < 0) {
      return NextResponse.json(
        { error: "Surplus trigger threshold cannot be negative." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(minimumBalanceThreshold) || minimumBalanceThreshold < 0) {
      return NextResponse.json(
        { error: "Minimum balance floor cannot be negative." },
        { status: 400 }
      );
    }

    let startDate: Date | undefined;
    let endDate: Date | undefined;
    if (periodType === "CUSTOM") {
      if (!body.startDate || !body.endDate) {
        return NextResponse.json(
          { error: "Start date and end date are required for custom time range." },
          { status: 400 }
        );
      }
      startDate = new Date(body.startDate);
      endDate = new Date(body.endDate);
      if (isNaN(startDate.getTime()) || isNaN(endDate.getTime()) || startDate > endDate) {
        return NextResponse.json(
          { error: "Invalid custom date range." },
          { status: 400 }
        );
      }
    }

    const includedWalletIds = Array.isArray(body.includedWalletIds)
      ? body.includedWalletIds
          .map((id: unknown) => String(id))
          .filter((id: string) => mongoose.Types.ObjectId.isValid(id))
          .map((id: string) => new mongoose.Types.ObjectId(id))
      : [];

    // Optional initial allocations (used by first-time setup wizard)
    let initialAllocations:
      | Array<{
          name: string;
          targetAmount: number;
          priorityRank: number;
          percentage: number;
          order: number;
          transferredAmount: number;
        }>
      | undefined;

    if (Array.isArray(body.allocations)) {
      const sanitized: SavingsAllocationInput[] = [];
      for (let i = 0; i < body.allocations.length; i++) {
        const a = body.allocations[i];
        const aName = typeof a?.name === "string" ? a.name.trim() : "";
        const aTarget = Number(a?.targetAmount);
        const aRank = Math.max(1, Math.floor(Number(a?.priorityRank) || 1));
        const aPct = Number(a?.percentage ?? 100);
        if (!aName || !Number.isFinite(aTarget) || aTarget <= 0) {
          return NextResponse.json(
            { error: `Allocation item #${i + 1} requires a valid name and target > 0.` },
            { status: 400 }
          );
        }
        sanitized.push({
          name: aName.slice(0, 80),
          targetAmount: aTarget,
          priorityRank: aRank,
          percentage: Math.max(0, Math.min(100, aPct)),
          order: i,
        });
      }
      const compactedInitial = compactPriorityRanks(sanitized);
      const rankCounts = new Map<number, number>();
      for (const s of compactedInitial) {
        rankCounts.set(s.priorityRank, (rankCounts.get(s.priorityRank) || 0) + 1);
      }
      for (const s of compactedInitial) {
        if ((rankCounts.get(s.priorityRank) || 0) === 1) s.percentage = 100;
      }
      const validation = validateRankPercentages(compactedInitial);
      if (!validation.valid) {
        return NextResponse.json(
          { error: validation.errors[0]?.message || "Shared-rank percentages must sum to 100%." },
          { status: 400 }
        );
      }
      initialAllocations = compactedInitial.map((s, idx) => ({
        name: s.name,
        targetAmount: s.targetAmount,
        priorityRank: s.priorityRank,
        percentage: s.percentage,
        order: idx,
        transferredAmount: 0,
      }));
    }

    const resolvedPeriod = resolveSavingsPeriodRange(
      periodType,
      periodType === "CUSTOM" ? startDate : undefined,
      periodType === "CUSTOM" ? endDate : undefined,
      new Date()
    );

    await SavingsPlan.findOneAndUpdate(
      { userId: user._id },
      {
        $set: {
          name,
          targetAmount,
          currency: currency === "NTD" ? "TWD" : currency,
          periodType,
          startDate: periodType === "CUSTOM" ? startDate : undefined,
          endDate: periodType === "CUSTOM" ? endDate : undefined,
          activePeriodStart: resolvedPeriod.startDate,
          activePeriodEnd: resolvedPeriod.endDate,
          triggerMode,
          minimumBalanceThreshold,
          surplusTriggerThreshold,
          "settings.preventBelowExpectedBalance": preventBelowExpectedBalance,
          "settings.safetyFloorMode": safetyFloorMode,
          includedWalletIds,
          ...(initialAllocations !== undefined ? { allocations: initialAllocations } : {}),
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    const state = await computeSavingsPlanState(user._id, currency);
    return NextResponse.json({ success: true, ...state });
  } catch (error) {
    console.error("[savings-plan PUT] Error:", error);
    return NextResponse.json({ error: "Failed to save Savings Plan" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const planDoc = await SavingsPlan.findOne({ userId: user._id });
    if (!planDoc) {
      return NextResponse.json({ error: "Savings Plan not found." }, { status: 404 });
    }

    // Quick action: exclude a wallet from plan scope
    if (body.excludeWalletId && mongoose.Types.ObjectId.isValid(String(body.excludeWalletId))) {
      const targetId = String(body.excludeWalletId);
      const currentIds = (planDoc.includedWalletIds || []).map((id) => String(id));
      if (currentIds.length === 0) {
        // Was "All Wallets" -> populate with all other non-archived wallets except targetId
        const WalletModel = (await import("@/models/Wallet")).default;
        const allWallets = await WalletModel.find({
          userId: user._id,
          archived: { $ne: true },
        })
          .select("_id")
          .lean();
        planDoc.includedWalletIds = allWallets
          .map((w) => new mongoose.Types.ObjectId(String(w._id)))
          .filter((id) => String(id) !== targetId);
      } else {
        planDoc.includedWalletIds = planDoc.includedWalletIds.filter(
          (id) => String(id) !== targetId
        );
      }
      await planDoc.save();
    }

    let gateChangedNotice: string | undefined;
    const planCurrency = planDoc.currency || "TWD";
    const displayCode = getCurrencyDisplayCode(planCurrency);
    const decimals = getCurrencyDecimals(planCurrency);
    const factor = Math.pow(10, decimals);
    const roundVal = (n: number) => Math.round(n * factor) / factor;

    // Update Savings Plan settings
    if (body.settings && typeof body.settings === "object") {
      const rawMode = body.settings.safetyFloorMode;
      const hasValidMode = rawMode === "OFF" || rawMode === "WARN" || rawMode === "CONFIRM";
      if (hasValidMode || typeof body.settings.preventBelowExpectedBalance === "boolean") {
        const nextMode: SafetyFloorMode = hasValidMode
          ? rawMode
          : body.settings.preventBelowExpectedBalance
          ? "CONFIRM"
          : "OFF";
        planDoc.settings = {
          ...(planDoc.settings || {}),
          safetyFloorMode: nextMode,
          preventBelowExpectedBalance: nextMode === "CONFIRM",
        };
        await planDoc.save();
      }
    }

    // Manual Savings Override (adjusts manualSavingsOffset without altering the normal minimum balance floor)
    if (
      body.adjustSavingsMode === "ADD" ||
      body.adjustSavingsMode === "REMOVE" ||
      body.adjustSavingsMode === "RESET"
    ) {
      const totalScoped = await computeTotalScopedBalance(
        user._id,
        user.email,
        planDoc.includedWalletIds || [],
        planCurrency
      );
      const normalGate = roundVal(
        (planDoc.minimumBalanceThreshold || 0) + (planDoc.surplusTriggerThreshold || 0)
      );
      const claimedTotal = roundVal(
        (planDoc.claimedAllocations || []).reduce(
          (sum, c) => sum + Math.max(0, (c.amount || 0) - (c.spentAmount || 0)),
          0
        )
      );
      const floatingCash = roundVal(Math.max(0, totalScoped - claimedTotal));
      const normalAvailable = roundVal(Math.max(0, floatingCash - normalGate));
      const oldOffset = roundVal(Number(planDoc.manualSavingsOffset) || 0);
      const oldActiveSavings = roundVal(
        Math.min(floatingCash, Math.max(0, normalAvailable + oldOffset))
      );

      if (body.adjustSavingsMode === "RESET") {
        planDoc.manualSavingsOffset = 0;
        gateChangedNotice = `Savings override reset to Auto. Your normal safety floor (${normalGate.toLocaleString()} ${displayCode}) is active.`;
        planDoc.activityLogs.unshift({
          _id: new mongoose.Types.ObjectId(),
          type: "MANUAL_SAVINGS_ADJUST",
          title: "Savings override reset",
          message: gateChangedNotice,
          previousAmount: oldOffset,
          newAmount: 0,
          createdAt: new Date(),
        });
        await planDoc.save();
      } else {
        const adjustAmt = roundVal(Number(body.adjustSavingsAmount));
        if (!Number.isFinite(adjustAmt) || adjustAmt <= 0) {
          return NextResponse.json(
            { error: "Please enter a valid positive amount." },
            { status: 400 }
          );
        }

        if (body.adjustSavingsMode === "ADD") {
          const maxAddable = roundVal(Math.max(0, floatingCash - oldActiveSavings));
          if (adjustAmt > maxAddable + 1e-6) {
            return NextResponse.json(
              {
                error: `Cannot add ${adjustAmt.toLocaleString()} ${displayCode} — only ${maxAddable.toLocaleString()} ${displayCode} of unallocated wallet cash is available.`,
              },
              { status: 400 }
            );
          }
          const newOffset = roundVal(oldOffset + adjustAmt);
          const newActive = roundVal(Math.min(floatingCash, Math.max(0, normalAvailable + newOffset)));
          const bufferLeft = roundVal(Math.max(0, floatingCash - newActive));
          const dipAmount = roundVal(Math.max(0, normalGate - bufferLeft));
          planDoc.manualSavingsOffset = newOffset;
          gateChangedNotice =
            dipAmount > 0
              ? `Boosted savings by +${adjustAmt.toLocaleString()} ${displayCode} (safety floor untouched at ${normalGate.toLocaleString()} ${displayCode}; buffer is ${dipAmount.toLocaleString()} ${displayCode} below normal).`
              : `Boosted savings by +${adjustAmt.toLocaleString()} ${displayCode}.`;
          planDoc.activityLogs.unshift({
            _id: new mongoose.Types.ObjectId(),
            type: "MANUAL_SAVINGS_ADJUST",
            title: "Manual savings boost",
            message: gateChangedNotice,
            amount: adjustAmt,
            previousAmount: oldOffset,
            newAmount: newOffset,
            createdAt: new Date(),
          });
          await planDoc.save();
        } else {
          if (adjustAmt > oldActiveSavings + 1e-6) {
            return NextResponse.json(
              {
                error: `Cannot hold back ${adjustAmt.toLocaleString()} ${displayCode} — it exceeds your current active savings (${oldActiveSavings.toLocaleString()} ${displayCode}).`,
              },
              { status: 400 }
            );
          }
          const newOffset = roundVal(oldOffset - adjustAmt);
          planDoc.manualSavingsOffset = newOffset;
          gateChangedNotice = `Held back ${adjustAmt.toLocaleString()} ${displayCode} from active savings (safety floor stays ${normalGate.toLocaleString()} ${displayCode}).`;
          planDoc.activityLogs.unshift({
            _id: new mongoose.Types.ObjectId(),
            type: "MANUAL_SAVINGS_ADJUST",
            title: "Manual savings held back",
            message: gateChangedNotice,
            amount: adjustAmt,
            previousAmount: oldOffset,
            newAmount: newOffset,
            createdAt: new Date(),
          });
          await planDoc.save();
        }
      }
    }

    // Lock (Claim) a fulfilled allocation into Claimables list
    if (body.claimAllocationId && mongoose.Types.ObjectId.isValid(String(body.claimAllocationId))) {
      const targetAllocId = String(body.claimAllocationId);
      const currentState = await computeSavingsPlanState(user._id, planCurrency);
      const alloc = currentState.allocationResult?.allocations.find((a) => a.id === targetAllocId);
      if (!alloc) {
        return NextResponse.json({ error: "Allocation item not found." }, { status: 404 });
      }
      if (!alloc.isTargetReached) {
        return NextResponse.json(
          { error: `"${alloc.name}" must be 100% fulfilled before locking into Claimables.` },
          { status: 400 }
        );
      }
      const alreadyClaimed = (planDoc.claimedAllocations || []).some(
        (c) => c.allocationId && String(c.allocationId) === targetAllocId && c.amount - (c.spentAmount || 0) > 0
      );
      if (alreadyClaimed) {
        return NextResponse.json(
          { error: `"${alloc.name}" is already locked in Claimables.` },
          { status: 400 }
        );
      }

      planDoc.claimedAllocations.unshift({
        _id: new mongoose.Types.ObjectId(),
        allocationId: new mongoose.Types.ObjectId(alloc.id),
        name: alloc.name,
        amount: alloc.effectiveTargetAmount,
        spentAmount: 0,
        periodLabel: currentState.period?.label,
        claimedAt: new Date(),
      });
      planDoc.activityLogs.unshift({
        _id: new mongoose.Types.ObjectId(),
        type: "CLAIM_ALLOCATION",
        title: "Allocation locked to Claimables",
        message: `Locked "${alloc.name}" (${alloc.effectiveTargetAmount.toLocaleString()} ${displayCode}) into Claimables.`,
        amount: alloc.effectiveTargetAmount,
        createdAt: new Date(),
      });
      await planDoc.save();
    }

    // Release (Unlock) a claimable allocation back
    if (body.releaseClaimableId && mongoose.Types.ObjectId.isValid(String(body.releaseClaimableId))) {
      const targetId = String(body.releaseClaimableId);
      const item = (planDoc.claimedAllocations || []).find((c) => String(c._id) === targetId);
      if (!item) {
        return NextResponse.json({ error: "Claimable item not found." }, { status: 404 });
      }
      planDoc.claimedAllocations = planDoc.claimedAllocations.filter(
        (c) => String(c._id) !== targetId
      );
      planDoc.activityLogs.unshift({
        _id: new mongoose.Types.ObjectId(),
        type: "RELEASE_CLAIMABLE",
        title: "Claimable released",
        message: `Released "${item.name}" (${Math.max(0, item.amount - (item.spentAmount || 0)).toLocaleString()} ${displayCode}) from Claimables.`,
        amount: Math.max(0, item.amount - (item.spentAmount || 0)),
        createdAt: new Date(),
      });
      await planDoc.save();
    }

    // Spend / Redeem from a Claimable allocation (wallet required & flagged)
    if (body.spendClaimableId && mongoose.Types.ObjectId.isValid(String(body.spendClaimableId))) {
      const targetId = String(body.spendClaimableId);
      const spendAmt = roundVal(Number(body.spendAmount));
      const item = (planDoc.claimedAllocations || []).find((c) => String(c._id) === targetId);
      if (!item) {
        return NextResponse.json({ error: "Claimable item not found." }, { status: 404 });
      }
      const remaining = roundVal(Math.max(0, item.amount - (item.spentAmount || 0)));
      if (!Number.isFinite(spendAmt) || spendAmt <= 0 || spendAmt > remaining + 1e-6) {
        return NextResponse.json(
          { error: `Spend amount must be between 0 and ${remaining.toLocaleString()} ${displayCode}.` },
          { status: 400 }
        );
      }

      if (!body.walletId || !mongoose.Types.ObjectId.isValid(String(body.walletId))) {
        return NextResponse.json(
          { error: "Please select a wallet from your Savings Plan to deduct from." },
          { status: 400 }
        );
      }

      const includedIds = (planDoc.includedWalletIds || []).map((id) => String(id));
      if (includedIds.length > 0 && !includedIds.includes(String(body.walletId))) {
        return NextResponse.json(
          { error: "Selected wallet is not part of your Savings Plan scope." },
          { status: 400 }
        );
      }

      const wallet = await Wallet.findOne({
        _id: body.walletId,
        $or: [
          { userId: user._id },
          { sharedWith: { $elemMatch: { email: user.email.toLowerCase(), status: "ACCEPTED" } } },
        ],
      });
      if (!wallet) {
        return NextResponse.json({ error: "Selected wallet not found." }, { status: 404 });
      }

      const rates = await getExchangeRates("IDR");
      const walletCurrency = wallet.currency || "IDR";
      const convertedWalletAmount =
        planCurrency === walletCurrency
          ? spendAmt
          : Math.round(convertCurrency(spendAmt, planCurrency, walletCurrency, rates) * 100) / 100;

      const spendRecordId = new mongoose.Types.ObjectId();
      const txCategory =
        typeof body.category === "string" && body.category.trim()
          ? body.category.trim()
          : "other_expense";
      const txSubCategory =
        typeof body.subCategory === "string" && body.subCategory.trim()
          ? body.subCategory.trim()
          : undefined;

      await Wallet.findByIdAndUpdate(wallet._id, {
        $inc: { balance: -convertedWalletAmount },
      });

      const tx = await Transaction.create({
        userId: user._id,
        type: "EXPENSE",
        title:
          typeof body.note === "string" && body.note.trim()
            ? body.note.trim().slice(0, 100)
            : `${item.name} (From Savings)`,
        amount: convertedWalletAmount,
        currency: walletCurrency,
        convertedAmountIDR: convertToIDR(convertedWalletAmount, walletCurrency, rates),
        category: txCategory,
        subCategory: txSubCategory,
        walletId: wallet._id,
        date: new Date(),
        description:
          typeof body.note === "string" && body.note.trim()
            ? body.note.trim().slice(0, 200)
            : `Spent from claimed savings goal "${item.name}"`,
        excludeFromReport: true,
        isFromSavingsGoal: true,
        savingsGoalName: item.name,
        savingsPlanSpendId: spendRecordId,
      });

      item.spentAmount = roundVal((item.spentAmount || 0) + spendAmt);
      if (item.allocationId) {
        const linkedAlloc = planDoc.allocations.find(
          (a) => String(a._id) === String(item.allocationId)
        );
        if (linkedAlloc) {
          linkedAlloc.spentAmount = Math.min(
            linkedAlloc.targetAmount,
            roundVal((linkedAlloc.spentAmount || 0) + spendAmt)
          );
        }
      }

      planDoc.spendRecords.unshift({
        _id: spendRecordId,
        allocationId: item.allocationId,
        allocationName: item.name,
        claimableId: item._id,
        amount: spendAmt,
        convertedWalletAmount,
        walletId: wallet._id,
        walletName: wallet.name,
        walletCurrency,
        transactionId: tx._id,
        category: txCategory,
        subCategory: txSubCategory,
        note: typeof body.note === "string" ? body.note.trim().slice(0, 200) : undefined,
        spentAt: new Date(),
      });
      if (planDoc.spendRecords.length > 100) {
        planDoc.spendRecords = planDoc.spendRecords.slice(0, 100);
      }

      planDoc.activityLogs.unshift({
        _id: new mongoose.Types.ObjectId(),
        type: "SPEND_CLAIMABLE",
        title: `Spent from ${item.name}`,
        message: `Redeemed ${spendAmt.toLocaleString()} ${displayCode} from claimed "${item.name}" via ${wallet.name}.`,
        amount: spendAmt,
        walletId: wallet._id,
        walletName: wallet.name,
        createdAt: new Date(),
      });
      if (planDoc.activityLogs.length > 100) {
        planDoc.activityLogs = planDoc.activityLogs.slice(0, 100);
      }
      await planDoc.save();
    }

    const state = await computeSavingsPlanState(user._id, planDoc.currency || "TWD");
    return NextResponse.json({
      success: true,
      ...(gateChangedNotice ? { gateChangedNotice } : {}),
      ...state,
    });
  } catch (error) {
    console.error("[savings-plan PATCH] Error:", error);
    return NextResponse.json({ error: "Failed to update Savings Plan" }, { status: 500 });
  }
}
