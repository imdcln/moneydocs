import type { BudgetPeriodType } from "@/lib/budgetUtils";
import type {
  ComputedSavingsAllocation,
  RankGroupSummary,
  SavingsSurplusEvaluation,
  SavingsTriggerMode,
} from "@/lib/savingsPlanUtils";

export interface SavingsSpendRecord {
  _id: string;
  allocationId?: string;
  allocationName: string;
  claimableId?: string;
  amount: number;
  convertedWalletAmount: number;
  walletId: string;
  walletName: string;
  walletCurrency: string;
  transactionId?: string;
  category: string;
  subCategory?: string;
  note?: string;
  spentAt: string;
  revertedAt?: string;
}

export interface SavingsActivityLogRecord {
  _id: string;
  type:
    | "LOCK"
    | "UNLOCK"
    | "CLAIM_ALLOCATION"
    | "RELEASE_CLAIMABLE"
    | "SPEND_CLAIMABLE"
    | "MANUAL_SAVINGS_ADJUST"
    | "PERIOD_ARCHIVED"
    | "AUTO_DRAWDOWN"
    | "BALANCE_BELOW_FLOOR"
    | "BALANCE_ADJUSTMENT"
    | "TRANSFER_IN_SCOPE"
    | "TRANSFER_OUT_SCOPE"
    | "GOAL_TRANSFER"
    | "ALLOCATION_SPEND"
    | "UNDO_SPEND"
    | "SURPLUS_DROP";
  title: string;
  message: string;
  amount?: number;
  previousAmount?: number;
  newAmount?: number;
  walletId?: string;
  walletName?: string;
  createdAt: string;
}

export interface ClaimedAllocationRecord {
  _id: string;
  allocationId?: string;
  name: string;
  amount: number;
  spentAmount: number;
  remainingAmount: number;
  periodLabel?: string;
  claimedAt: string;
  note?: string;
}

export interface SavingsPeriodAllocationSnapshotRecord {
  name: string;
  targetAmount: number;
  allocatedAmount: number;
  isTargetReached: boolean;
  claimed: boolean;
}

export interface SavingsPeriodHistoryRecord {
  _id: string;
  periodType: BudgetPeriodType;
  periodLabel: string;
  startDate: string;
  endDate: string;
  targetAmount: number;
  savedAmount: number;
  minimumBalanceThreshold: number;
  totalScopedBalance: number;
  currency: string;
  isTargetReached: boolean;
  allocationsSnapshot: SavingsPeriodAllocationSnapshotRecord[];
  archivedAt: string;
}

export type SafetyFloorMode = "OFF" | "WARN" | "CONFIRM";

export interface SavingsPlanSettings {
  preventBelowExpectedBalance: boolean;
  safetyFloorMode?: SafetyFloorMode;
}

export interface SavingsPlanTransferRecord {
  _id: string;
  allocationId?: string;
  allocationName?: string;
  walletId: string;
  walletName: string;
  amount: number;
  convertedAmount: number;
  walletCurrency: string;
  note?: string;
  transferredAt: string;
}

export interface SavingsPlanConfig {
  _id: string;
  name: string;
  targetAmount: number;
  currency: string;
  periodType: BudgetPeriodType;
  startDate: string | null;
  endDate: string | null;
  triggerMode: SavingsTriggerMode;
  minimumBalanceThreshold: number;
  surplusTriggerThreshold: number;
  manualSavingsOffset: number;
  lockedSavings: number;
  settings: SavingsPlanSettings;
  includedWalletIds: string[];
  allocations: Array<{
    _id: string;
    name: string;
    targetAmount: number;
    priorityRank: number;
    percentage: number;
    order: number;
    transferredAmount: number;
    spentAmount: number;
    lastTransferredAt?: string;
    lastTransferredWalletId?: string;
  }>;
  claimedAllocations: ClaimedAllocationRecord[];
  periodHistory: SavingsPeriodHistoryRecord[];
  planTransfers: SavingsPlanTransferRecord[];
  spendRecords: SavingsSpendRecord[];
  activityLogs: SavingsActivityLogRecord[];
}

export interface SavingsPlanPeriodInfo {
  startDate: string;
  endDate: string;
  label: string;
  totalDays: number;
  daysRemaining: number;
}

export interface BudgetComparisonData {
  hasBudgets: boolean;
  budgetCount: number;
  startingBudget: number;
  budgetSpent: number;
  ongoingRemainingBudget: number;
  daysRemaining: number;
}

export interface SavingsPlanApiResponse {
  hasPlan: boolean;
  defaultCurrency?: string;
  plan: SavingsPlanConfig | null;
  period: SavingsPlanPeriodInfo | null;
  evaluation: SavingsSurplusEvaluation | null;
  budgetComparison: BudgetComparisonData | null;
  allocationResult: {
    allocations: ComputedSavingsAllocation[];
    rankGroups: RankGroupSummary[];
    totalAllocated: number;
    unallocatedSurplus: number;
  } | null;
  overallTransferStatus: {
    totalTransferred: number;
    remainingTransferable: number;
    isFullyTransferred: boolean;
  } | null;
  drawdownNotice?: string | null;
}

export interface WalletOption {
  _id: string;
  name: string;
  type: string;
  balance: number;
  currency: string;
  icon?: string;
  isDefault?: boolean;
}
