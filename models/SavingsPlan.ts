import mongoose, { Schema, Document, Model, Types } from "mongoose";
import type { BudgetPeriodType } from "@/lib/budgetUtils";

export type SavingsTriggerMode = "INCOME_EXPENSE" | "MINIMUM_BALANCE";

export type SafetyFloorMode = "OFF" | "WARN" | "CONFIRM";

export type SavingsActivityType =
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

export interface ISavingsSpendRecord {
  _id: Types.ObjectId;
  allocationId?: Types.ObjectId;
  allocationName: string;
  claimableId?: Types.ObjectId;
  amount: number;
  convertedWalletAmount: number;
  walletId: Types.ObjectId;
  walletName: string;
  walletCurrency: string;
  transactionId?: Types.ObjectId;
  category: string;
  subCategory?: string;
  note?: string;
  spentAt: Date;
  revertedAt?: Date;
}

export interface IClaimedAllocation {
  _id: Types.ObjectId;
  allocationId?: Types.ObjectId;
  name: string;
  amount: number;
  spentAmount: number;
  periodLabel?: string;
  claimedAt: Date;
  note?: string;
}

export interface ISavingsPeriodAllocationSnapshot {
  name: string;
  targetAmount: number;
  allocatedAmount: number;
  isTargetReached: boolean;
  claimed: boolean;
}

export interface ISavingsPeriodHistory {
  _id: Types.ObjectId;
  periodType: BudgetPeriodType;
  periodLabel: string;
  startDate: Date;
  endDate: Date;
  targetAmount: number;
  savedAmount: number;
  minimumBalanceThreshold: number;
  totalScopedBalance: number;
  currency: string;
  isTargetReached: boolean;
  allocationsSnapshot: ISavingsPeriodAllocationSnapshot[];
  archivedAt: Date;
}

export interface ISavingsPlanSettings {
  preventBelowExpectedBalance: boolean;
  safetyFloorMode?: SafetyFloorMode;
}

export interface ISavingsActivityLog {
  _id: Types.ObjectId;
  type: SavingsActivityType;
  title: string;
  message: string;
  amount?: number;
  previousAmount?: number;
  newAmount?: number;
  walletId?: Types.ObjectId;
  walletName?: string;
  createdAt: Date;
}

export interface ISavingsAllocation {
  _id: Types.ObjectId;
  name: string;
  targetAmount: number;
  priorityRank: number;
  percentage: number;
  order: number;
  transferredAmount: number;
  spentAmount: number;
  lastTransferredAt?: Date;
  lastTransferredWalletId?: Types.ObjectId;
}

export interface ISavingsPlanTransfer {
  _id: Types.ObjectId;
  allocationId?: Types.ObjectId;
  allocationName?: string;
  walletId: Types.ObjectId;
  walletName: string;
  amount: number;
  convertedAmount: number;
  walletCurrency: string;
  note?: string;
  transferredAt: Date;
}

export interface ISavingsPlan extends Document {
  userId: Types.ObjectId;
  name: string;
  targetAmount: number;
  currency: string;
  periodType: BudgetPeriodType;
  startDate?: Date;
  endDate?: Date;
  triggerMode: SavingsTriggerMode;
  minimumBalanceThreshold: number;
  surplusTriggerThreshold: number;
  manualSavingsOffset: number;
  lockedSavings: number;
  activePeriodStart?: Date;
  activePeriodEnd?: Date;
  settings: ISavingsPlanSettings;
  includedWalletIds: Types.ObjectId[];
  allocations: ISavingsAllocation[];
  claimedAllocations: IClaimedAllocation[];
  periodHistory: ISavingsPeriodHistory[];
  planTransfers: ISavingsPlanTransfer[];
  spendRecords: ISavingsSpendRecord[];
  activityLogs: ISavingsActivityLog[];
  createdAt: Date;
  updatedAt: Date;
}

const SavingsAllocationSchema = new Schema<ISavingsAllocation>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    targetAmount: { type: Number, required: true, min: 1 },
    priorityRank: { type: Number, required: true, min: 1, default: 1 },
    percentage: { type: Number, required: true, min: 0, max: 100, default: 100 },
    order: { type: Number, default: 0 },
    transferredAmount: { type: Number, default: 0, min: 0 },
    spentAmount: { type: Number, default: 0, min: 0 },
    lastTransferredAt: { type: Date },
    lastTransferredWalletId: { type: Schema.Types.ObjectId, ref: "Wallet" },
  },
  { _id: true }
);

const SavingsPlanTransferSchema = new Schema<ISavingsPlanTransfer>(
  {
    allocationId: { type: Schema.Types.ObjectId },
    allocationName: { type: String, trim: true },
    walletId: { type: Schema.Types.ObjectId, ref: "Wallet", required: true },
    walletName: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0 },
    convertedAmount: { type: Number, required: true, min: 0 },
    walletCurrency: { type: String, required: true, default: "TWD" },
    note: { type: String, trim: true, maxlength: 200 },
    transferredAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const SavingsSpendRecordSchema = new Schema<ISavingsSpendRecord>(
  {
    allocationId: { type: Schema.Types.ObjectId },
    allocationName: { type: String, required: true, trim: true, maxlength: 80 },
    claimableId: { type: Schema.Types.ObjectId },
    amount: { type: Number, required: true, min: 0 },
    convertedWalletAmount: { type: Number, required: true, min: 0 },
    walletId: { type: Schema.Types.ObjectId, ref: "Wallet", required: true },
    walletName: { type: String, required: true, trim: true },
    walletCurrency: { type: String, required: true, default: "TWD" },
    transactionId: { type: Schema.Types.ObjectId, ref: "Transaction" },
    category: { type: String, required: true, default: "other_expense" },
    subCategory: { type: String },
    note: { type: String, trim: true, maxlength: 200 },
    spentAt: { type: Date, default: Date.now },
    revertedAt: { type: Date },
  },
  { _id: true }
);

const SavingsActivityLogSchema = new Schema<ISavingsActivityLog>(
  {
    type: {
      type: String,
      enum: [
        "LOCK",
        "UNLOCK",
        "CLAIM_ALLOCATION",
        "RELEASE_CLAIMABLE",
        "SPEND_CLAIMABLE",
        "MANUAL_SAVINGS_ADJUST",
        "PERIOD_ARCHIVED",
        "AUTO_DRAWDOWN",
        "BALANCE_BELOW_FLOOR",
        "BALANCE_ADJUSTMENT",
        "TRANSFER_IN_SCOPE",
        "TRANSFER_OUT_SCOPE",
        "GOAL_TRANSFER",
        "ALLOCATION_SPEND",
        "UNDO_SPEND",
        "SURPLUS_DROP",
      ],
      required: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 400 },
    amount: { type: Number },
    previousAmount: { type: Number },
    newAmount: { type: Number },
    walletId: { type: Schema.Types.ObjectId, ref: "Wallet" },
    walletName: { type: String, trim: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const ClaimedAllocationSchema = new Schema<IClaimedAllocation>(
  {
    allocationId: { type: Schema.Types.ObjectId },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    amount: { type: Number, required: true, min: 0 },
    spentAmount: { type: Number, default: 0, min: 0 },
    periodLabel: { type: String, trim: true, maxlength: 120 },
    claimedAt: { type: Date, default: Date.now },
    note: { type: String, trim: true, maxlength: 200 },
  },
  { _id: true }
);

const SavingsPeriodAllocationSnapshotSchema = new Schema<ISavingsPeriodAllocationSnapshot>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    targetAmount: { type: Number, required: true, min: 0 },
    allocatedAmount: { type: Number, required: true, min: 0 },
    isTargetReached: { type: Boolean, default: false },
    claimed: { type: Boolean, default: false },
  },
  { _id: false }
);

const SavingsPeriodHistorySchema = new Schema<ISavingsPeriodHistory>(
  {
    periodType: {
      type: String,
      enum: ["WEEK", "MONTH", "QUARTER", "YEAR", "CUSTOM"],
      required: true,
    },
    periodLabel: { type: String, required: true, trim: true, maxlength: 120 },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    targetAmount: { type: Number, required: true, min: 0 },
    savedAmount: { type: Number, required: true, min: 0 },
    minimumBalanceThreshold: { type: Number, required: true, min: 0 },
    totalScopedBalance: { type: Number, required: true },
    currency: { type: String, required: true, default: "TWD" },
    isTargetReached: { type: Boolean, default: false },
    allocationsSnapshot: { type: [SavingsPeriodAllocationSnapshotSchema], default: [] },
    archivedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const SavingsPlanSchema = new Schema<ISavingsPlan>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true, default: "Savings Plan", maxlength: 80 },
    targetAmount: { type: Number, required: true, min: 1, default: 5000 },
    currency: { type: String, required: true, default: "TWD" },
    periodType: {
      type: String,
      enum: ["WEEK", "MONTH", "QUARTER", "YEAR", "CUSTOM"],
      default: "MONTH",
    },
    startDate: { type: Date },
    endDate: { type: Date },
    triggerMode: {
      type: String,
      enum: ["INCOME_EXPENSE", "MINIMUM_BALANCE"],
      default: "MINIMUM_BALANCE",
    },
    minimumBalanceThreshold: { type: Number, required: true, min: 0, default: 0 },
    surplusTriggerThreshold: { type: Number, required: true, min: 0, default: 0 },
    manualSavingsOffset: { type: Number, required: true, default: 0 },
    lockedSavings: { type: Number, required: true, min: 0, default: 0 },
    activePeriodStart: { type: Date },
    activePeriodEnd: { type: Date },
    settings: {
      preventBelowExpectedBalance: { type: Boolean, default: false },
      safetyFloorMode: {
        type: String,
        enum: ["OFF", "WARN", "CONFIRM"],
        default: "WARN",
      },
    },
    includedWalletIds: [{ type: Schema.Types.ObjectId, ref: "Wallet" }],
    allocations: { type: [SavingsAllocationSchema], default: [] },
    claimedAllocations: { type: [ClaimedAllocationSchema], default: [] },
    periodHistory: { type: [SavingsPeriodHistorySchema], default: [] },
    planTransfers: { type: [SavingsPlanTransferSchema], default: [] },
    spendRecords: { type: [SavingsSpendRecordSchema], default: [] },
    activityLogs: { type: [SavingsActivityLogSchema], default: [] },
  },
  { timestamps: true }
);

const SavingsPlan: Model<ISavingsPlan> =
  mongoose.models.SavingsPlan ?? mongoose.model<ISavingsPlan>("SavingsPlan", SavingsPlanSchema);

export default SavingsPlan;
