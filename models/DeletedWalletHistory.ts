import mongoose, { Schema, Document, Model, Types } from "mongoose";

export interface IDeletedWalletPoint {
  t: number;
  balance: number;
  hasAdjustment?: boolean;
}

export interface IDeletedWalletHistory extends Document {
  walletId: Types.ObjectId;
  userId: Types.ObjectId;
  walletName: string;
  currency: string;
  originalCreatedAt: Date;
  deletedAt: Date;
  finalBalance: number;
  includedForUserIds: Types.ObjectId[];
  points: IDeletedWalletPoint[];
  createdAt: Date;
  updatedAt: Date;
}

const DeletedWalletPointSchema = new Schema<IDeletedWalletPoint>(
  {
    t: { type: Number, required: true },
    balance: { type: Number, required: true },
    hasAdjustment: { type: Boolean },
  },
  { _id: false }
);

const DeletedWalletHistorySchema = new Schema<IDeletedWalletHistory>(
  {
    walletId: { type: Schema.Types.ObjectId, required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    walletName: { type: String, required: true, trim: true, maxlength: 80 },
    currency: { type: String, required: true, default: "IDR" },
    originalCreatedAt: { type: Date, required: true },
    deletedAt: { type: Date, required: true, default: Date.now },
    finalBalance: { type: Number, required: true, default: 0 },
    includedForUserIds: [{ type: Schema.Types.ObjectId, ref: "User" }],
    points: { type: [DeletedWalletPointSchema], default: [] },
  },
  { timestamps: true }
);

DeletedWalletHistorySchema.index({ includedForUserIds: 1, deletedAt: -1 });

const DeletedWalletHistory: Model<IDeletedWalletHistory> =
  mongoose.models.DeletedWalletHistory ??
  mongoose.model<IDeletedWalletHistory>("DeletedWalletHistory", DeletedWalletHistorySchema);

export default DeletedWalletHistory;
