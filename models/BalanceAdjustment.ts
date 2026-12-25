import mongoose, { Schema, Document, Model, Types } from "mongoose";

export type BalanceAdjustmentSource = "MANUAL" | "TRANSFER";

export interface IBalanceAdjustment extends Document {
  userId: Types.ObjectId;
  walletId: Types.ObjectId;
  walletName: string;
  currency: string;
  previousBalance: number;
  newBalance: number;
  delta: number;
  note?: string;
  source?: BalanceAdjustmentSource;
  createdAt: Date;
  updatedAt: Date;
}

const BalanceAdjustmentSchema = new Schema<IBalanceAdjustment>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    walletId: { type: Schema.Types.ObjectId, ref: "Wallet", required: true, index: true },
    walletName: { type: String, required: true, trim: true },
    currency: { type: String, required: true, default: "TWD" },
    previousBalance: { type: Number, required: true },
    newBalance: { type: Number, required: true },
    delta: { type: Number, required: true },
    note: { type: String, trim: true, maxlength: 500 },
    source: { type: String, enum: ["MANUAL", "TRANSFER"], default: "MANUAL" },
  },
  { timestamps: true }
);

BalanceAdjustmentSchema.index({ userId: 1, createdAt: -1 });
BalanceAdjustmentSchema.index({ walletId: 1, createdAt: -1 });

const BalanceAdjustment: Model<IBalanceAdjustment> =
  mongoose.models.BalanceAdjustment ??
  mongoose.model<IBalanceAdjustment>("BalanceAdjustment", BalanceAdjustmentSchema);

export default BalanceAdjustment;
