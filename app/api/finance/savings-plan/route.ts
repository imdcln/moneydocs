import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongoose";
import User from "@/models/User";
import Transaction from "@/models/Transaction";
import Budget from "@/models/Budget";
import SavingsPlan from "@/models/SavingsPlan";
import { getExchangeRates, convertCurrency } from "@/lib/currency";
import { type BudgetPeriodType } from "@/lib/budgetUtils";
import {
  resolveSavingsPeriodRange,
  evaluateSavingsSurplus,
  allocateSavingsByPriority,
  getCurrencyDecimals,
  validateRankPercentages,
  compactPriorityRanks,
  type SavingsAllocationInput,
} from "@/lib/savingsPlanUtils";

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
  const planDoc = await SavingsPlan.findOne({ userId }).lean();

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
    };
  }

  const includedWalletObjectIds = (planDoc.includedWalletIds || [])
    .map((id) => String(id))
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  const plan = {
    _id: String(planDoc._id),
    name: planDoc.name || "Savings Plan",
    targetAmount: planDoc.targetAmount || 5000,
    currency: planDoc.currency || defaultCurrency || "TWD",
    periodType: (planDoc.periodType || "MONTH") as BudgetPeriodType,
    startDate: planDoc.startDate ? new Date(planDoc.startDate).toISOString() : null,
    endDate: planDoc.endDate ? new Date(planDoc.endDate).toISOString() : null,
    surplusTriggerThreshold: planDoc.surplusTriggerThreshold ?? 0,
    includedWalletIds: includedWalletObjectIds.map((id) => String(id)),
    allocations: (planDoc.allocations || []).map((a, idx) => ({
      _id: String(a._id),
      name: a.name,
      targetAmount: a.targetAmount,
      priorityRank: a.priorityRank,
      percentage: a.percentage,
      order: a.order ?? idx,
      transferredAmount: a.transferredAmount ?? 0,
      lastTransferredAt: a.lastTransferredAt
        ? new Date(a.lastTransferredAt).toISOString()
        : undefined,
      lastTransferredWalletId: a.lastTransferredWalletId
        ? String(a.lastTransferredWalletId)
        : undefined,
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
  };

  const period = resolveSavingsPeriodRange(
    plan.periodType,
    plan.startDate,
    plan.endDate,
    new Date()
  );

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

  const evaluation = evaluateSavingsSurplus({
    cumulativeIncome,
    cumulativeExpenses,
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
    const surplusTriggerThreshold =
      body.surplusTriggerThreshold !== undefined && body.surplusTriggerThreshold !== null
        ? Number(body.surplusTriggerThreshold)
        : 0;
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
          surplusTriggerThreshold,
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
