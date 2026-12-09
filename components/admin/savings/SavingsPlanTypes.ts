import type { BudgetPeriodType } from "@/lib/budgetUtils";
import type {
  ComputedSavingsAllocation,
  RankGroupSummary,
  SavingsSurplusEvaluation,
} from "@/lib/savingsPlanUtils";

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
  surplusTriggerThreshold: number;
  includedWalletIds: string[];
  allocations: Array<{
    _id: string;
    name: string;
    targetAmount: number;
    priorityRank: number;
    percentage: number;
    order: number;
    transferredAmount: number;
    lastTransferredAt?: string;
    lastTransferredWalletId?: string;
  }>;
  planTransfers: SavingsPlanTransferRecord[];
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
