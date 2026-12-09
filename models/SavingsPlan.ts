import mongoose, { Schema, Document, Model, Types } from "mongoose";
import type { BudgetPeriodType } from "@/lib/budgetUtils";

export interface ISavingsAllocation {
  _id: Types.ObjectId;
  name: string;
  targetAmount: number;
  priorityRank: number;
  percentage: number;
  order: number;
  transferredAmount: number;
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
  surplusTriggerThreshold: number;
  includedWalletIds: Types.ObjectId[];
  allocations: ISavingsAllocation[];
  planTransfers: ISavingsPlanTransfer[];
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
    surplusTriggerThreshold: { type: Number, required: true, min: 0, default: 0 },
    includedWalletIds: [{ type: Schema.Types.ObjectId, ref: "Wallet" }],
    allocations: { type: [SavingsAllocationSchema], default: [] },
    planTransfers: { type: [SavingsPlanTransferSchema], default: [] },
  },
  { timestamps: true }
);

const SavingsPlan: Model<ISavingsPlan> =
  mongoose.models.SavingsPlan ?? mongoose.model<ISavingsPlan>("SavingsPlan", SavingsPlanSchema);

export default SavingsPlan;
