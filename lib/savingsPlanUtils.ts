import {
  type BudgetPeriodType,
  getWeekRange,
  getMonthRange,
  getQuarterRange,
  getYearRange,
  formatBudgetPeriodDisplay,
  getDaysBetween,
} from "@/lib/budgetUtils";
import { CURRENCY_INFO, getCurrencyDisplayCode, type SupportedCurrency } from "@/lib/currency";

export type SavingsTriggerMode = "INCOME_EXPENSE" | "MINIMUM_BALANCE";

export interface SavingsAllocationInput {
  _id?: string;
  clientId?: string;
  name: string;
  targetAmount: number;
  priorityRank: number;
  percentage: number;
  order?: number;
  transferredAmount?: number;
  spentAmount?: number;
  lastTransferredAt?: string | Date;
  lastTransferredWalletId?: string;
}

export interface ComputedSavingsAllocation extends SavingsAllocationInput {
  id: string;
  effectiveTargetAmount: number;
  allocatedAmount: number;
  remainingToTarget: number;
  percentComplete: number;
  isTargetReached: boolean;
  transferredAmount: number;
  spentAmount: number;
  remainingSpendable: number;
  isFullySpent: boolean;
  remainingTransferable: number;
  isFullyTransferred: boolean;
  overflowReceived: number;
}

export interface RankGroupSummary {
  priorityRank: number;
  items: ComputedSavingsAllocation[];
  percentageSum: number;
  isValidPercentageSum: boolean;
  totalTarget: number;
  totalAllocated: number;
}

export type SurplusStatus = "NO_SURPLUS" | "BELOW_THRESHOLD" | "TRIGGERED";

export interface SavingsSurplusEvaluation {
  triggerMode: SavingsTriggerMode;
  cumulativeIncome: number;
  cumulativeExpenses: number;
  netSurplus: number;
  totalScopedBalance: number;
  lockedSavings: number;
  claimedSavingsTotal: number;
  expectedExistingMoney: number;
  isBelowExpectedMoney: boolean;
  expectedMoneyShortfall: number;
  floatingSpendableCash: number;
  minimumBalanceThreshold: number;
  effectiveBalanceGate: number;
  manualSavingsOffset: number;
  normalAvailableSavings: number;
  bufferRemaining: number;
  floorDipAmount: number;
  isUsingFloorOverride: boolean;
  peakNetSurplus: number;
  hasSurplusDecreased: boolean;
  surplusDropAmount: number;
  surplusTriggerThreshold: number;
  targetAmount: number;
  status: SurplusStatus;
  isTriggered: boolean;
  /** Unclaimed virtual savings counted toward Savings Plan allocations */
  availableSavings: number;
  /** Progress capped at targetAmount for the hero progress bar (available + claimed) */
  planSavedAmount: number;
  planPercentComplete: number;
  isPlanTargetReached: boolean;
  /** Additional balance needed to clear the minimum balance gate (0 once cleared) */
  amountToTrigger: number;
  statusMessage: string;
}

export interface RankValidationError {
  priorityRank: number;
  sum: number;
  message: string;
}

/**
 * Returns the decimal places for rounding in the given currency (0 for TWD/NTD/IDR/JPY/VND).
 */
export function getCurrencyDecimals(currency: string): number {
  const norm = currency.toUpperCase() === "NTD" ? "TWD" : currency.toUpperCase();
  const meta = CURRENCY_INFO[norm as SupportedCurrency];
  return meta ? meta.decimals : 0;
}

/**
 * Floors an amount to the currency's smallest unit (e.g. integer NTD for TWD) so
 * distributed amounts never exceed available net surplus.
 */
export function floorToCurrencyUnit(amount: number, decimals = 0): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const factor = Math.pow(10, decimals);
  return Math.floor(amount * factor + 1e-9) / factor;
}

/**
 * Resolves the concrete [startDate, endDate] for a Savings Plan period.
 */
export function resolveSavingsPeriodRange(
  periodType: BudgetPeriodType,
  customStart?: Date | string | null,
  customEnd?: Date | string | null,
  refDate = new Date()
): { startDate: Date; endDate: Date; label: string; totalDays: number; daysRemaining: number } {
  let startDate: Date;
  let endDate: Date;

  switch (periodType) {
    case "WEEK": {
      const r = getWeekRange(refDate);
      startDate = r.startDate;
      endDate = r.endDate;
      break;
    }
    case "QUARTER": {
      const r = getQuarterRange(refDate);
      startDate = r.startDate;
      endDate = r.endDate;
      break;
    }
    case "YEAR": {
      const r = getYearRange(refDate);
      startDate = r.startDate;
      endDate = r.endDate;
      break;
    }
    case "CUSTOM": {
      if (customStart && customEnd) {
        const s = new Date(customStart);
        const e = new Date(customEnd);
        if (!isNaN(s.getTime()) && !isNaN(e.getTime()) && s <= e) {
          startDate = new Date(s.getFullYear(), s.getMonth(), s.getDate(), 0, 0, 0, 0);
          endDate = new Date(e.getFullYear(), e.getMonth(), e.getDate(), 23, 59, 59, 999);
          const spanDays = getDaysBetween(startDate, endDate);
          // Advance repeating custom cycle if the current period has already ended
          while (refDate.getTime() > endDate.getTime()) {
            startDate = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + spanDays, 0, 0, 0, 0);
            endDate = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + spanDays - 1, 23, 59, 59, 999);
          }
          break;
        }
      }
      const fallback = getMonthRange(refDate);
      startDate = fallback.startDate;
      endDate = fallback.endDate;
      break;
    }
    case "MONTH":
    default: {
      const r = getMonthRange(refDate);
      startDate = r.startDate;
      endDate = r.endDate;
      break;
    }
  }

  const totalDays = getDaysBetween(startDate, endDate);
  const nowDay = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate()).getTime();
  const endDay = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate()).getTime();
  const daysRemaining = endDay >= nowDay ? Math.max(0, Math.round((endDay - nowDay) / 86400000)) : 0;

  const prefixMap: Record<BudgetPeriodType, string> = {
    WEEK: "Weekly",
    MONTH: "Monthly",
    QUARTER: "Quarterly",
    YEAR: "Yearly",
    CUSTOM: `Every ${totalDays} ${totalDays === 1 ? "day" : "days"}`,
  };
  const formattedDates = formatBudgetPeriodDisplay(periodType, startDate, endDate)
    .replace(/^This (week|month|quarter|year)\s*/i, "");

  return {
    startDate,
    endDate,
    label: `${prefixMap[periodType]} ${formattedDates}`.trim(),
    totalDays,
    daysRemaining,
  };
}

/**
 * Evaluates total scoped wallet balance against the minimum balance gate and claimed
 * allocations. Always uses MINIMUM_BALANCE mode for clear, user-friendly tracking.
 */
export function evaluateSavingsSurplus(params: {
  triggerMode?: SavingsTriggerMode;
  cumulativeIncome: number;
  cumulativeExpenses: number;
  totalScopedBalance?: number;
  lockedSavings?: number;
  claimedSavingsTotal?: number;
  minimumBalanceThreshold?: number;
  manualSavingsOffset?: number;
  targetAmount: number;
  surplusTriggerThreshold?: number;
  currency?: string;
  peakNetSurplus?: number;
}): SavingsSurplusEvaluation {
  const triggerMode: SavingsTriggerMode = "MINIMUM_BALANCE";
  const currencyCode = params.currency || "TWD";
  const displayCode = getCurrencyDisplayCode(currencyCode);
  const decimals = getCurrencyDecimals(currencyCode);
  const factor = Math.pow(10, decimals);
  const roundVal = (n: number) => Math.round(n * factor) / factor;

  const cumulativeIncome = roundVal(Math.max(0, params.cumulativeIncome || 0));
  const cumulativeExpenses = roundVal(Math.max(0, params.cumulativeExpenses || 0));
  const targetAmount = Math.max(1, roundVal(params.targetAmount || 1));
  const surplusTriggerThreshold = Math.max(0, roundVal(params.surplusTriggerThreshold || 0));
  const minimumBalanceThreshold = Math.max(0, roundVal(params.minimumBalanceThreshold || 0));
  const effectiveBalanceGate = roundVal(minimumBalanceThreshold + surplusTriggerThreshold);
  const manualSavingsOffset = roundVal(Number(params.manualSavingsOffset) || 0);
  const isUsingFloorOverride = Math.abs(manualSavingsOffset) > 0;

  const totalScopedBalance = roundVal(params.totalScopedBalance ?? 0);
  const claimedSavingsTotal = roundVal(Math.max(0, params.claimedSavingsTotal ?? 0));
  const lockedSavings = claimedSavingsTotal;
  const floatingSpendableCash = roundVal(Math.max(0, totalScopedBalance - claimedSavingsTotal));

  const expectedExistingMoney = roundVal(effectiveBalanceGate + claimedSavingsTotal);
  const expectedMoneyShortfall = roundVal(Math.max(0, expectedExistingMoney - totalScopedBalance));
  const isBelowExpectedMoney = claimedSavingsTotal > 0 && totalScopedBalance < expectedExistingMoney;

  const netSurplus = roundVal(cumulativeIncome - cumulativeExpenses);
  const clampedCurrent = Math.max(0, netSurplus);
  const peakNetSurplus = roundVal(Math.max(clampedCurrent, params.peakNetSurplus ?? clampedCurrent));
  const surplusDropAmount = peakNetSurplus > clampedCurrent ? roundVal(peakNetSurplus - clampedCurrent) : 0;
  const hasSurplusDecreased = surplusDropAmount > 0;

  if (totalScopedBalance <= 0) {
    const planSavedAmount = Math.min(claimedSavingsTotal, targetAmount);
    const planPercentComplete = Math.min(100, Math.round((planSavedAmount / targetAmount) * 100));
    return {
      triggerMode,
      cumulativeIncome,
      cumulativeExpenses,
      netSurplus,
      totalScopedBalance,
      lockedSavings,
      claimedSavingsTotal,
      expectedExistingMoney,
      isBelowExpectedMoney,
      expectedMoneyShortfall,
      floatingSpendableCash,
      minimumBalanceThreshold,
      effectiveBalanceGate,
      manualSavingsOffset,
      normalAvailableSavings: 0,
      bufferRemaining: 0,
      floorDipAmount: 0,
      isUsingFloorOverride,
      peakNetSurplus,
      hasSurplusDecreased,
      surplusDropAmount,
      surplusTriggerThreshold,
      targetAmount,
      status: "NO_SURPLUS",
      isTriggered: false,
      availableSavings: 0,
      planSavedAmount,
      planPercentComplete,
      isPlanTargetReached: planSavedAmount >= targetAmount,
      amountToTrigger: expectedExistingMoney,
      statusMessage: `Scoped wallet balance is 0 ${displayCode} — savings start counting once balance exceeds ${effectiveBalanceGate} ${displayCode}.`,
    };
  }

  const normalAvailableSavings = floorToCurrencyUnit(
    Math.max(0, floatingSpendableCash - effectiveBalanceGate),
    decimals
  );
  const availableSavings = floorToCurrencyUnit(
    Math.min(floatingSpendableCash, Math.max(0, normalAvailableSavings + manualSavingsOffset)),
    decimals
  );
  const bufferRemaining = roundVal(Math.max(0, floatingSpendableCash - availableSavings));
  const floorDipAmount = roundVal(Math.max(0, effectiveBalanceGate - bufferRemaining));

  if (availableSavings <= 0) {
    const amountToTrigger = roundVal(Math.max(0, effectiveBalanceGate - floatingSpendableCash));
    const planSavedAmount = Math.min(claimedSavingsTotal, targetAmount);
    const planPercentComplete = Math.min(100, Math.round((planSavedAmount / targetAmount) * 100));
    return {
      triggerMode,
      cumulativeIncome,
      cumulativeExpenses,
      netSurplus,
      totalScopedBalance,
      lockedSavings,
      claimedSavingsTotal,
      expectedExistingMoney,
      isBelowExpectedMoney,
      expectedMoneyShortfall,
      floatingSpendableCash,
      minimumBalanceThreshold,
      effectiveBalanceGate,
      manualSavingsOffset,
      normalAvailableSavings,
      bufferRemaining,
      floorDipAmount,
      isUsingFloorOverride,
      peakNetSurplus,
      hasSurplusDecreased,
      surplusDropAmount,
      surplusTriggerThreshold,
      targetAmount,
      status: "BELOW_THRESHOLD",
      isTriggered: false,
      availableSavings: 0,
      planSavedAmount,
      planPercentComplete,
      isPlanTargetReached: planSavedAmount >= targetAmount,
      amountToTrigger,
      statusMessage: isBelowExpectedMoney
        ? `Scoped balance (${totalScopedBalance} ${displayCode}) is below expected ${expectedExistingMoney} ${displayCode} (Threshold + Claimed Savings).`
        : manualSavingsOffset < 0
        ? `Savings held back by manual adjustment (${manualSavingsOffset} ${displayCode}).`
        : `Scoped balance must exceed ${effectiveBalanceGate} ${displayCode} before new savings start counting.`,
    };
  }

  const totalProgress = roundVal(availableSavings + claimedSavingsTotal);
  const planSavedAmount = Math.min(totalProgress, targetAmount);
  const planPercentComplete = Math.min(100, Math.round((planSavedAmount / targetAmount) * 100));
  const isPlanTargetReached = totalProgress >= targetAmount;

  return {
    triggerMode,
    cumulativeIncome,
    cumulativeExpenses,
    netSurplus,
    totalScopedBalance,
    lockedSavings,
    claimedSavingsTotal,
    expectedExistingMoney,
    isBelowExpectedMoney,
    expectedMoneyShortfall,
    floatingSpendableCash,
    minimumBalanceThreshold,
    effectiveBalanceGate,
    manualSavingsOffset,
    normalAvailableSavings,
    bufferRemaining,
    floorDipAmount,
    isUsingFloorOverride,
    peakNetSurplus,
    hasSurplusDecreased,
    surplusDropAmount,
    surplusTriggerThreshold,
    targetAmount,
    status: "TRIGGERED",
    isTriggered: true,
    availableSavings,
    planSavedAmount,
    planPercentComplete,
    isPlanTargetReached,
    amountToTrigger: 0,
    statusMessage: isPlanTargetReached
      ? "Target Reached! Your savings have fulfilled your Savings Plan goal."
      : floorDipAmount > 0
      ? `Manual override active — ${availableSavings} ${displayCode} counting toward goals (${floorDipAmount} ${displayCode} below your normal safety floor).`
      : `Minimum balance floor cleared — ${availableSavings} ${displayCode} above ${effectiveBalanceGate} ${displayCode} is actively allocating.`,
  };
}

/**
 * Compacts arbitrary priorityRank numbers (e.g. [1, 100]) into contiguous
 * ranks starting at 1 (e.g. [1, 2]) while preserving relative rank order.
 */
export function compactPriorityRanks<T extends { priorityRank: number }>(items: T[]): T[] {
  const uniqueRanks = Array.from(
    new Set(items.map((it) => Math.max(1, Math.floor(it.priorityRank || 1))))
  ).sort((a, b) => a - b);
  const rankMap = new Map<number, number>();
  uniqueRanks.forEach((r, idx) => rankMap.set(r, idx + 1));

  return items.map((it) => ({
    ...it,
    priorityRank: rankMap.get(Math.max(1, Math.floor(it.priorityRank || 1))) ?? 1,
  }));
}

/**
 * Generates deterministic percentages summing to exactly 100 for N items in a shared rank.
 * Example: count = 3 -> [34, 33, 33]
 */
export function splitEvenlyForRank(count: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [100];
  const base = Math.floor(100 / count);
  const remainder = 100 - base * count;
  return Array.from({ length: count }, (_, idx) => (idx < remainder ? base + 1 : base));
}

/**
 * Validates that every rank with 2+ items has percentages summing to exactly 100%.
 */
export function validateRankPercentages(items: SavingsAllocationInput[]): {
  valid: boolean;
  errors: RankValidationError[];
} {
  const byRank = new Map<number, SavingsAllocationInput[]>();
  for (const item of items) {
    const rank = Math.max(1, Math.floor(item.priorityRank || 1));
    const list = byRank.get(rank) || [];
    list.push(item);
    byRank.set(rank, list);
  }

  const errors: RankValidationError[] = [];
  for (const [rank, group] of Array.from(byRank.entries()).sort((a, b) => a[0] - b[0])) {
    if (group.length >= 2) {
      const sum = Math.round(group.reduce((acc, it) => acc + (Number(it.percentage) || 0), 0) * 100) / 100;
      if (Math.abs(sum - 100) > 0.001) {
        errors.push({
          priorityRank: rank,
          sum,
          message: `Priority Rank ${rank} has ${group.length} items summing to ${sum}% — must equal exactly 100%.`,
        });
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Distributes `availableSavings` across allocation items by priority rank (lowest rank number first),
 * splitting proportionally within shared ranks using deterministic largest-remainder integer/unit
 * rounding, capping each item at its `targetAmount`, and cascading overflow to unfulfilled items
 * in the same rank or down to subsequent priority ranks.
 */
export function allocateSavingsByPriority(
  availableSavings: number,
  items: SavingsAllocationInput[],
  currency = "TWD"
): {
  allocations: ComputedSavingsAllocation[];
  rankGroups: RankGroupSummary[];
  totalAllocated: number;
  unallocatedSurplus: number;
} {
  const decimals = getCurrencyDecimals(currency);
  const unitFactor = Math.pow(10, decimals);
  const toUnits = (v: number) => Math.max(0, Math.floor(v * unitFactor + 1e-9));
  const fromUnits = (u: number) => u / unitFactor;

  let remainingUnits = toUnits(availableSavings);

  // Normalize & sort items deterministically
  const normalized = items.map((item, idx) => {
    const spentAmount = Math.max(0, Math.min(item.targetAmount || 0, Number(item.spentAmount) || 0));
    const effectiveTargetAmount = Math.max(0, (item.targetAmount || 0) - spentAmount);
    return {
      ...item,
      id: String(item._id || item.clientId || `item_${idx}`),
      priorityRank: Math.max(1, Math.floor(item.priorityRank || 1)),
      effectiveTargetAmount,
      targetUnits: Math.max(0, toUnits(effectiveTargetAmount)),
      order: item.order ?? idx,
      percentage: Number(item.percentage) || 0,
      transferredAmount: Math.max(0, Number(item.transferredAmount) || 0),
      spentAmount,
    };
  });

  const allocatedUnitsMap = new Map<string, number>();
  const directUnitsMap = new Map<string, number>();
  for (const item of normalized) {
    allocatedUnitsMap.set(item.id, 0);
    directUnitsMap.set(item.id, 0);
  }

  // Group by ascending priorityRank
  const rankMap = new Map<number, typeof normalized>();
  for (const item of normalized) {
    const list = rankMap.get(item.priorityRank) || [];
    list.push(item);
    rankMap.set(item.priorityRank, list);
  }

  const sortedRanks = Array.from(rankMap.keys()).sort((a, b) => a - b);

  for (const rank of sortedRanks) {
    const group = rankMap.get(rank)!.slice().sort((a, b) => a.order - b.order);
    if (remainingUnits <= 0) break;

    let pass = 0;
    while (remainingUnits > 0) {
      const unfulfilled = group.filter(
        (it) => (allocatedUnitsMap.get(it.id) || 0) < it.targetUnits
      );
      if (unfulfilled.length === 0) break;

      const totalNeedUnits = unfulfilled.reduce(
        (sum, it) => sum + (it.targetUnits - (allocatedUnitsMap.get(it.id) || 0)),
        0
      );
      if (totalNeedUnits <= 0) break;

      // Single unfulfilled item in this rank receives all needed funds up to remainingUnits
      if (unfulfilled.length === 1) {
        const only = unfulfilled[0];
        const need = only.targetUnits - (allocatedUnitsMap.get(only.id) || 0);
        const give = Math.min(remainingUnits, need);
        allocatedUnitsMap.set(only.id, (allocatedUnitsMap.get(only.id) || 0) + give);
        if (pass === 0 && group.length === 1) {
          directUnitsMap.set(only.id, (directUnitsMap.get(only.id) || 0) + give);
        }
        remainingUnits -= give;
        break;
      }

      // Compute weights (fallback to equal weights if all percentages are 0)
      const rawWeightSum = unfulfilled.reduce((acc, it) => acc + Math.max(0, it.percentage), 0);
      const useEqualWeights = rawWeightSum <= 0;
      const effectiveTotalWeight = useEqualWeights ? unfulfilled.length : rawWeightSum;

      // Distribute proportionally, capping at each item's remaining need, using largest-remainder
      const shares = unfulfilled.map((it) => {
        const need = it.targetUnits - (allocatedUnitsMap.get(it.id) || 0);
        const w = useEqualWeights ? 1 : Math.max(0, it.percentage);
        const exact = (remainingUnits * w) / effectiveTotalWeight;
        const cappedExact = Math.min(need, exact);
        const floorVal = Math.floor(cappedExact);
        return {
          item: it,
          need,
          cappedExact,
          floorVal,
          remainder: cappedExact - floorVal,
        };
      });

      const sumFloor = shares.reduce((acc, s) => acc + s.floorVal, 0);
      const sumCappedExact = shares.reduce((acc, s) => acc + s.cappedExact, 0);
      const iterTarget = Math.min(remainingUnits, totalNeedUnits, Math.round(sumCappedExact + 1e-9));
      let leftover = Math.max(0, iterTarget - sumFloor);

      // Sort by largest remainder descending, deterministic tie-breaker by order
      const sortedForRemainder = shares
        .slice()
        .sort((a, b) => {
          if (Math.abs(b.remainder - a.remainder) > 1e-9) {
            return b.remainder - a.remainder;
          }
          return a.item.order - b.item.order;
        });

      const givenMap = new Map<string, number>();
      for (const s of shares) {
        givenMap.set(s.item.id, s.floorVal);
      }

      for (const s of sortedForRemainder) {
        if (leftover <= 0) break;
        const currentGiven = givenMap.get(s.item.id) || 0;
        if (currentGiven < s.need) {
          givenMap.set(s.item.id, currentGiven + 1);
          leftover -= 1;
        }
      }

      let totalGivenThisPass = 0;
      for (const s of shares) {
        const g = givenMap.get(s.item.id) || 0;
        if (g > 0) {
          allocatedUnitsMap.set(s.item.id, (allocatedUnitsMap.get(s.item.id) || 0) + g);
          if (pass === 0) {
            directUnitsMap.set(s.item.id, (directUnitsMap.get(s.item.id) || 0) + g);
          }
          totalGivenThisPass += g;
        }
      }

      // Safety guard if remainingUnits > 0 (e.g. 1 unit) couldn't be assigned via floor/round
      if (totalGivenThisPass === 0) {
        const first = unfulfilled[0];
        allocatedUnitsMap.set(first.id, (allocatedUnitsMap.get(first.id) || 0) + 1);
        totalGivenThisPass = 1;
      }

      remainingUnits -= totalGivenThisPass;
      pass += 1;
    }
  }

  const computedAllocations: ComputedSavingsAllocation[] = normalized.map((item) => {
    const allocUnits = allocatedUnitsMap.get(item.id) || 0;
    const allocatedAmount = fromUnits(allocUnits);
    const directAmount = fromUnits(directUnitsMap.get(item.id) || 0);
    const effectiveTargetAmount = item.effectiveTargetAmount;
    const remainingToTarget = Math.max(0, effectiveTargetAmount - allocatedAmount);
    const percentComplete =
      item.targetAmount > 0
        ? Math.min(100, Math.round(((item.spentAmount + allocatedAmount) / item.targetAmount) * 100))
        : 0;
    const isTargetReached =
      (effectiveTargetAmount > 0 && allocatedAmount >= effectiveTargetAmount) ||
      (effectiveTargetAmount === 0 && item.spentAmount > 0);
    const transferredAmount = Math.min(item.targetAmount, item.transferredAmount);
    const remainingTransferable =
      effectiveTargetAmount > 0 && isTargetReached
        ? Math.max(0, effectiveTargetAmount - Math.max(0, transferredAmount - item.spentAmount))
        : 0;
    const isFullyTransferred =
      transferredAmount >= item.targetAmount && item.targetAmount > 0;
    // Allow spending from both completed AND in-progress goals up to what's actually allocated/saved
    const remainingSpendable = isTargetReached
      ? Math.max(0, effectiveTargetAmount)
      : Math.max(0, allocatedAmount);
    const isFullySpent = item.spentAmount >= item.targetAmount && item.targetAmount > 0;

    return {
      ...item,
      effectiveTargetAmount,
      allocatedAmount,
      remainingToTarget,
      percentComplete,
      isTargetReached,
      transferredAmount,
      spentAmount: item.spentAmount,
      remainingSpendable,
      isFullySpent,
      remainingTransferable,
      isFullyTransferred,
      overflowReceived: Math.max(0, allocatedAmount - directAmount),
    };
  });

  const rankGroups: RankGroupSummary[] = sortedRanks.map((rank) => {
    const groupItems = computedAllocations
      .filter((a) => a.priorityRank === rank)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const percentageSum =
      Math.round(groupItems.reduce((acc, it) => acc + (Number(it.percentage) || 0), 0) * 100) / 100;
    const isValidPercentageSum =
      groupItems.length <= 1 ? true : Math.abs(percentageSum - 100) <= 0.001;
    const totalTarget = groupItems.reduce((acc, it) => acc + it.targetAmount, 0);
    const totalAllocated = groupItems.reduce((acc, it) => acc + it.allocatedAmount, 0);

    return {
      priorityRank: rank,
      items: groupItems,
      percentageSum,
      isValidPercentageSum,
      totalTarget,
      totalAllocated,
    };
  });

  const totalAllocated = computedAllocations.reduce((acc, it) => acc + it.allocatedAmount, 0);
  const unallocatedSurplus = fromUnits(remainingUnits);

  return {
    allocations: computedAllocations,
    rankGroups,
    totalAllocated,
    unallocatedSurplus,
  };
}
