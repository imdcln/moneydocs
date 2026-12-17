import mongoose, { Schema, Document, Model, Types } from "mongoose";

export interface IUserDevice {
  deviceId: string;
  name: string;
  type: string;
  lastActive: Date;
  isCurrent?: boolean;
}

export interface IPushSubscription {
  type?: "web" | "fcm";
  endpoint: string;
  keys?: {
    p256dh: string;
    auth: string;
  };
  fcmToken?: string;
  deviceId?: string;
  userAgent?: string;
  createdAt?: Date;
}

export interface IUser extends Document {
  name: string;
  email: string;
  password?: string | null;
  passwordHash?: string | null;
  image?: string;
  googleId?: string;
  authProvider?: "credentials" | "google";
  isVerified?: boolean;
  emailOtpEnabled?: boolean;
  verificationCode?: string;
  verificationCodeExpires?: Date;
  baseCurrency: string;
  language?: "en" | "id";
  defaultWalletId?: Types.ObjectId;
  walletOrder?: Types.ObjectId[];
  hasCompletedOnboarding?: boolean;
  profileColor?: string;
  devices?: IUserDevice[];
  revokedDeviceIds?: string[];
  pushSubscriptions?: IPushSubscription[];
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, select: false, default: null },
    passwordHash: { type: String, select: false, default: null },
    image: { type: String },
    googleId: { type: String, sparse: true },
    authProvider: { type: String, enum: ["credentials", "google"], default: "credentials" },
    isVerified: { type: Boolean, default: false },
    emailOtpEnabled: { type: Boolean, default: false },
    verificationCode: { type: String, select: false },
    verificationCodeExpires: { type: Date, select: false },
    baseCurrency: { type: String, default: "IDR" },
    language: { type: String, enum: ["en", "id"], default: "en" },
    defaultWalletId: { type: Schema.Types.ObjectId, ref: "Wallet" },
    walletOrder: [{ type: Schema.Types.ObjectId, ref: "Wallet" }],
    hasCompletedOnboarding: { type: Boolean, default: false },
    profileColor: { type: String, default: "from-pink-500 to-rose-400" },
    revokedDeviceIds: [{ type: String }],
    devices: [
      {
        deviceId: { type: String, required: true },
        name: { type: String, required: true },
        type: { type: String, default: "mobile" },
        lastActive: { type: Date, default: Date.now },
        isCurrent: { type: Boolean, default: false },
      },
    ],
    pushSubscriptions: [
      {
        type: { type: String, enum: ["web", "fcm"], default: "web" },
        endpoint: { type: String, required: true },
        keys: {
          p256dh: { type: String },
          auth: { type: String },
        },
        fcmToken: { type: String },
        deviceId: { type: String },
        userAgent: { type: String },
        createdAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

// Keep password and passwordHash in sync
UserSchema.pre("save", function () {
  if (this.isModified("password") && this.password && !this.isModified("passwordHash")) {
    this.passwordHash = this.password;
  } else if (this.isModified("passwordHash") && this.passwordHash && !this.isModified("password")) {
    this.password = this.passwordHash;
  }
});

const User: Model<IUser> =
  mongoose.models.User ?? mongoose.model<IUser>("User", UserSchema);

export default User;
