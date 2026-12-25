import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { connectDB } from "@/lib/mongoose";
import User from "@/models/User";
import Wallet from "@/models/Wallet";
import Transaction from "@/models/Transaction";
import "@/models/Event";
import { getExchangeRates } from "@/lib/currency";
import { getUserWalletPermissions } from "@/lib/walletPermissions";
import TransactionsClient from "@/components/transactions/TransactionsClient";

const INITIAL_TX_LIMIT = 300;

function safeIsoDate(value: unknown, fallback = ""): string {
  if (!value) return fallback;
  const d = new Date(value as string | number | Date);
  return Number.isNaN(d.getTime()) ? fallback : d.toISOString();
}

function isNextRedirectError(err: unknown): boolean {
  return Boolean(
    err &&
      typeof err === "object" &&
      "digest" in err &&
      String((err as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT")
  );
}

export default async function TransactionsPage() {
  const session = await auth();
  if (!session?.user?.email) {
    redirect("/auth/signin");
  }

  try {
    await connectDB();

    const userEmail = session.user.email.toLowerCase().trim();
    const [user, rates, sharedWallets] = await Promise.all([
      User.findOne({ email: userEmail })
        .select("_id baseCurrency")
        .lean() as Promise<{ _id: { toString(): string }; baseCurrency?: string } | null>,
      getExchangeRates("USD"),
      Wallet.find({ "sharedWith.email": userEmail })
        .select("_id userId sharedWith")
        .lean(),
    ]);

    if (!user) {
      redirect("/auth/signin");
    }

    const userId = String(user._id);
    const readableSharedWalletIds = sharedWallets
      .filter((w) => getUserWalletPermissions(w as any, userEmail, userId).transactions.read)
      .map((w) => w._id);

    const query = {
      $or: [
        { userId },
        ...(readableSharedWalletIds.length > 0 ? [{ walletId: { $in: readableSharedWalletIds } }] : []),
      ],
    };

    const rawTransactions = await Transaction.find(query)
      .sort({ date: -1 })
      .limit(INITIAL_TX_LIMIT)
      .populate({ path: "walletId", select: "name icon currency", strictPopulate: false })
      .populate({ path: "eventId", select: "name icon currency status", strictPopulate: false })
      .lean();

    const nowIso = new Date().toISOString();
    const initialTransactions = rawTransactions.map((tx: any) => {
      let serializedWalletId: { _id: string; name: string; currency: string } | string | undefined;
      if (tx.walletId && typeof tx.walletId === "object" && "_id" in tx.walletId) {
        serializedWalletId = {
          _id: String(tx.walletId._id),
          name: tx.walletId.name || "",
          currency: tx.walletId.currency || "IDR",
        };
      } else if (tx.walletId) {
        serializedWalletId = String(tx.walletId);
      }

      let serializedEventId: string | undefined;
      if (tx.eventId && typeof tx.eventId === "object" && "_id" in tx.eventId) {
        serializedEventId = String(tx.eventId._id);
      } else if (tx.eventId) {
        serializedEventId = String(tx.eventId);
      }

      return {
        _id: String(tx._id),
        type: tx.type,
        title: tx.title || "",
        amount: Number(tx.amount) || 0,
        currency: tx.currency || "IDR",
        convertedAmountIDR: Number(tx.convertedAmountIDR ?? tx.amount) || 0,
        category: tx.category || "",
        subCategory: tx.subCategory,
        date: safeIsoDate(tx.date, nowIso),
        description: tx.description,
        eventId: serializedEventId,
        eventName: tx.eventName,
        eventCurrency: tx.eventCurrency,
        withPeople: Array.isArray(tx.withPeople) ? tx.withPeople : undefined,
        debtParty: tx.debtParty,
        debtDueDate: tx.debtDueDate ? safeIsoDate(tx.debtDueDate) || undefined : undefined,
        debtRepaidAmount: tx.debtRepaidAmount,
        debtStatus: tx.debtStatus,
        isFromSavingsGoal: Boolean(tx.isFromSavingsGoal),
        savingsGoalName: tx.savingsGoalName,
        debtPayments: Array.isArray(tx.debtPayments)
          ? tx.debtPayments.map((p: any) => ({
              _id: p._id ? String(p._id) : undefined,
              amount: Number(p.amount) || 0,
              currency: p.currency,
              date: safeIsoDate(p.date, ""),
              walletName: p.walletName,
              note: p.note,
            }))
          : undefined,
        walletId: serializedWalletId,
      };
    });

    return (
      <TransactionsClient
        initialTransactions={initialTransactions}
        initialUserCurrency={user.baseCurrency || "IDR"}
        initialRates={rates}
        hasMoreInitial={rawTransactions.length === INITIAL_TX_LIMIT}
      />
    );
  } catch (err) {
    if (isNextRedirectError(err)) {
      throw err;
    }
    console.error("[TransactionsPage] Server render fallback triggered:", err);
    return <TransactionsClient />;
  }
}
