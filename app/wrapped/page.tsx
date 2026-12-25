import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Types } from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongoose";
import User from "@/models/User";
import Wallet from "@/models/Wallet";
import Transaction from "@/models/Transaction";
import { getExchangeRates } from "@/lib/currency";
import { getUserWalletPermissions } from "@/lib/walletPermissions";
import { canAccessWrapped } from "@/lib/wrappedAccess";
import {
  aggregateWrappedData,
  type WrappedTransactionInput,
} from "@/lib/wrappedData";
import WrappedViewer from "@/components/wrapped/WrappedViewer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Money Docs Wrapped",
  description: "Your Money Docs year-in-review story.",
  robots: { index: false, follow: false },
};

export default async function WrappedPage() {
  const session = await auth();

  // Strict server-side guard: public Dec 30 to Jan 30, or developer email outside that window
  const access = canAccessWrapped(session?.user?.email);
  if (!session?.user?.email || !access.allowed) {
    notFound();
  }

  const selectedYear = access.wrappedYear;
  const userEmail = session.user.email.toLowerCase().trim();
  let userName = session.user.name || "Declane";
  let userCurrency = "TWD";
  let realTransactions: WrappedTransactionInput[] = [];
  let rates: Record<string, number> = {};

  try {
    await connectDB();
    const userDoc = (await User.findOne({ email: userEmail })
      .select("_id name baseCurrency")
      .lean()) as {
      _id: Types.ObjectId;
      name?: string;
      baseCurrency?: string;
    } | null;

    if (userDoc) {
      const userId = String(userDoc._id);
      if (userDoc.name) userName = userDoc.name;
      if (userDoc.baseCurrency) userCurrency = userDoc.baseCurrency;

      const [ownedWallets, sharedWallets] = await Promise.all([
        Wallet.find({ userId: userDoc._id })
          .select("_id excludeFromTotal")
          .lean(),
        Wallet.find({ "sharedWith.email": userEmail })
          .select("_id userId sharedWith excludeFromTotal")
          .lean(),
      ]);

      const excludedWalletIds = new Set<string>();
      for (const w of ownedWallets) {
        if (w.excludeFromTotal) {
          excludedWalletIds.add(String(w._id));
        }
      }

      const readableSharedWalletIds = sharedWallets
        .filter((w) => {
          const isOwner = String(w.userId) === userId;
          const memberEntry = w.sharedWith?.find(
            (m) => m.email?.toLowerCase().trim() === userEmail
          );
          const isExcluded = isOwner
            ? Boolean(w.excludeFromTotal)
            : Boolean(memberEntry?.excludeFromTotal);
          if (isExcluded) {
            excludedWalletIds.add(String(w._id));
            return false;
          }
          return getUserWalletPermissions(w as never, userEmail, userId).transactions.read;
        })
        .map((w) => w._id);

      const startOfYear = new Date(selectedYear, 0, 1, 0, 0, 0, 0);
      const startOfNextYear = new Date(selectedYear + 1, 0, 1, 0, 0, 0, 0);

      const rawTxDocs = (await Transaction.find({
        date: { $gte: startOfYear, $lt: startOfNextYear },
        $or: [
          { userId: userDoc._id },
          ...(readableSharedWalletIds.length > 0
            ? [{ walletId: { $in: readableSharedWalletIds } }]
            : []),
        ],
      })
        .select(
          "walletId type title amount currency category subCategory date excludeFromReport debtRepaidAmount debtStatus description"
        )
        .lean()) as Array<{
        _id: unknown;
        walletId?: Types.ObjectId | string | null;
        type: "EXPENSE" | "INCOME" | "DEBT" | "RECEIVABLE";
        title: string;
        amount: number;
        currency?: string;
        category: string;
        subCategory?: string;
        date: Date;
        excludeFromReport?: boolean;
        debtRepaidAmount?: number;
        debtStatus?: "UNPAID" | "PARTIAL" | "PAID";
        description?: string;
      }>;

      const filteredTxDocs =
        excludedWalletIds.size > 0
          ? rawTxDocs.filter(
              (tx) => !tx.walletId || !excludedWalletIds.has(String(tx.walletId))
            )
          : rawTxDocs;

      realTransactions = filteredTxDocs.map((tx) => ({
        _id: String(tx._id),
        type: tx.type,
        title: tx.title,
        amount: tx.amount,
        currency: tx.currency || userCurrency,
        category: tx.category,
        subCategory: tx.subCategory,
        date: tx.date.toISOString(),
        excludeFromReport: Boolean(tx.excludeFromReport),
        debtRepaidAmount: tx.debtRepaidAmount,
        debtStatus: tx.debtStatus,
        description: tx.description,
      }));
    }

    rates = await getExchangeRates("USD");
  } catch (err) {
    console.error("[wrapped page] Failed to load real transactions:", err);
  }

  const data = aggregateWrappedData(realTransactions, {
    year: selectedYear,
    currency: userCurrency,
    rates,
    isDemo: false,
  });

  return (
    <WrappedViewer
      data={data}
      isPublicWindow={access.isPublicWindow}
      userEmail={userEmail}
      userName={userName}
    />
  );
}
