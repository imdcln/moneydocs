import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongoose";
import Transaction from "@/models/Transaction";
import Wallet from "@/models/Wallet";
import User from "@/models/User";
import { getExchangeRates, convertCurrency } from "@/lib/currency";
import { getUserWalletPermissions } from "@/lib/walletPermissions";
import { getCategoryDisplayName } from "@/lib/categories";
import {
  buildTransactionsExcelBuffer,
  computeTransactionCashflowContribution,
  ExportTransactionRow,
} from "@/lib/exportTransactions";

function parseDateBoundary(value: string | null, endOfDay: boolean): Date | null {
  if (!value) return null;
  // Support YYYY-MM-DD or full ISO string
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number);
    return endOfDay
      ? new Date(y, m - 1, d, 23, 59, 59, 999)
      : new Date(y, m - 1, d, 0, 0, 0, 0);
  }
  const parsed = new Date(value);
  return isNaN(parsed.getTime()) ? null : parsed;
}

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();
    const user = (await User.findOne({ email: session.user.email })
      .select("_id baseCurrency")
      .lean()) as { _id: { toString(): string }; baseCurrency?: string } | null;

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = String(user._id);
    const userEmail = session.user.email.toLowerCase();
    const userBaseCurrency = user.baseCurrency || "IDR";

    const { searchParams } = new URL(req.url);
    const mode = searchParams.get("mode") === "preview" ? "preview" : "download";
    const walletId = searchParams.get("walletId") || "ALL";
    const dateFromParam = searchParams.get("dateFrom");
    const dateToParam = searchParams.get("dateTo");
    const dateRangeLabel = searchParams.get("dateRangeLabel") || "All Time";
    const typeFilter = searchParams.get("type") || "ALL";
    const categoryFilter = searchParams.get("category") || "ALL";
    const convertParam = searchParams.get("convert") === "1";
    const targetCurrencyParam = (searchParams.get("targetCurrency") || userBaseCurrency).toUpperCase();

    const parsedFrom = parseDateBoundary(dateFromParam, false);
    const parsedTo = parseDateBoundary(dateToParam, true);

    if (dateFromParam && !parsedFrom) {
      return NextResponse.json({ error: "Invalid start date." }, { status: 400 });
    }
    if (dateToParam && !parsedTo) {
      return NextResponse.json({ error: "Invalid end date." }, { status: 400 });
    }
    if (parsedFrom && parsedTo && parsedFrom > parsedTo) {
      return NextResponse.json(
        { error: "End date must be on or after start date." },
        { status: 400 }
      );
    }

    // Build wallet query & label
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const query: Record<string, any> = {};
    let walletLabel = "All Wallets";
    let defaultWalletCurrency = userBaseCurrency;

    if (walletId && walletId !== "ALL") {
      if (!Types.ObjectId.isValid(walletId)) {
        return NextResponse.json({ error: "Invalid wallet ID." }, { status: 400 });
      }
      const targetWallet = (await Wallet.findById(walletId)
        .select("_id name currency userId sharedWith")
        .lean()) as {
        _id: Types.ObjectId;
        name: string;
        currency: string;
        userId: Types.ObjectId;
        sharedWith?: Array<{ email: string; role: string; permissions?: unknown }>;
      } | null;

      if (!targetWallet) {
        return NextResponse.json({ error: "Wallet not found." }, { status: 404 });
      }

      const perms = getUserWalletPermissions(targetWallet as never, userEmail, userId);
      if (!perms.transactions.read) {
        return NextResponse.json(
          { error: "You do not have permission to view transactions in this wallet." },
          { status: 403 }
        );
      }

      query.walletId = new Types.ObjectId(walletId);
      walletLabel = targetWallet.name;
      defaultWalletCurrency = targetWallet.currency || userBaseCurrency;
    } else {
      const sharedWallets = await Wallet.find({ "sharedWith.email": userEmail })
        .select("_id userId sharedWith")
        .lean();
      const readableSharedWalletIds = sharedWallets
        .filter((w) => getUserWalletPermissions(w as never, userEmail, userId).transactions.read)
        .map((w) => w._id);

      query.$or = [
        { userId },
        ...(readableSharedWalletIds.length > 0
          ? [{ walletId: { $in: readableSharedWalletIds } }]
          : []),
      ];
    }

    if (typeFilter && typeFilter !== "ALL") {
      if (["EXPENSE", "INCOME", "DEBT"].includes(typeFilter)) {
        query.type = typeFilter;
      }
    }

    if (categoryFilter && categoryFilter !== "ALL") {
      query.category = categoryFilter;
    }

    if (parsedFrom || parsedTo) {
      query.date = {};
      if (parsedFrom) query.date.$gte = parsedFrom;
      if (parsedTo) query.date.$lte = parsedTo;
    }

    const rawTransactions = await Transaction.find(query)
      .sort({ date: -1 })
      .populate({ path: "walletId", select: "name currency", strictPopulate: false })
      .lean();

    const rates = await getExchangeRates("USD");

    const distinctCurrencies = new Set<string>();
    for (const tx of rawTransactions) {
      const wObj = tx.walletId as { currency?: string } | null | undefined;
      const c = (tx.currency || wObj?.currency || defaultWalletCurrency).toUpperCase();
      distinctCurrencies.add(c);
    }

    const isMixedWithoutConversion = !convertParam && distinctCurrencies.size > 1;
    const summaryCurrency = convertParam
      ? targetCurrencyParam
      : distinctCurrencies.size === 1
      ? Array.from(distinctCurrencies)[0]
      : targetCurrencyParam;

    let totalInflow = 0;
    let totalOutflow = 0;

    const exportRows: ExportTransactionRow[] = rawTransactions.map((tx) => {
      const wObj = tx.walletId as { _id?: unknown; name?: string; currency?: string } | null | undefined;
      const txCurrency = (tx.currency || wObj?.currency || defaultWalletCurrency).toUpperCase();
      const safeAmount = Number(tx.amount) || 0;
      const converted = convertParam
        ? convertCurrency(safeAmount, txCurrency, targetCurrencyParam, rates)
        : safeAmount;

      const contrib = computeTransactionCashflowContribution(
        {
          type: tx.type,
          amount: safeAmount,
          currency: txCurrency,
          category: tx.category,
          subCategory: tx.subCategory,
          debtRepaidAmount: tx.debtRepaidAmount,
          debtPayments: tx.debtPayments,
        },
        summaryCurrency,
        rates
      );
      totalInflow += contrib.inflow;
      totalOutflow += contrib.outflow;

      return {
        _id: String(tx._id),
        date: tx.date ? new Date(tx.date) : new Date(),
        type: tx.type,
        title: tx.title || "Untitled",
        category: tx.category,
        subCategory: tx.subCategory,
        categoryDisplay: getCategoryDisplayName(tx.category, tx.subCategory),
        walletName: wObj?.name || (walletId !== "ALL" ? walletLabel : "Unassigned"),
        amount: safeAmount,
        currency: txCurrency,
        convertedAmount: converted,
        targetCurrency: summaryCurrency,
        description: tx.description || "",
        debtRepaidAmount: tx.debtRepaidAmount,
        debtPayments: tx.debtPayments,
      };
    });

    const summary = {
      count: exportRows.length,
      inflow: totalInflow,
      outflow: totalOutflow,
      net: totalInflow - totalOutflow,
      currency: summaryCurrency,
      isMixedCurrencyWithoutConversion: isMixedWithoutConversion,
    };

    if (mode === "preview") {
      return NextResponse.json({
        summary,
        walletLabel,
        sampleTransactions: exportRows.slice(0, 8).map((r) => ({
          _id: r._id,
          date: r.date.toISOString(),
          type: r.type,
          title: r.title,
          category: r.category,
          subCategory: r.subCategory,
          categoryDisplay: r.categoryDisplay,
          walletName: r.walletName,
          amount: r.amount,
          currency: r.currency,
          convertedAmount: r.convertedAmount,
          targetCurrency: r.targetCurrency,
        })),
      });
    }

    if (exportRows.length === 0) {
      return NextResponse.json(
        { error: "No transactions match the selected filters." },
        { status: 400 }
      );
    }

    const typeLabel =
      typeFilter === "ALL"
        ? "All Types"
        : typeFilter === "EXPENSE"
        ? "Expenses"
        : typeFilter === "INCOME"
        ? "Income"
        : "Debt & Loan";

    const categoryLabel =
      categoryFilter === "ALL" ? "All Categories" : getCategoryDisplayName(categoryFilter);

    const buffer = await buildTransactionsExcelBuffer(exportRows, {
      walletLabel,
      dateRangeLabel,
      typeFilterLabel: typeLabel,
      categoryFilterLabel: categoryLabel,
      convertToTarget: convertParam,
      targetCurrency: summaryCurrency,
      generatedAt: new Date(),
      summary,
    });

    const safeSlug = walletLabel
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const todaySlug = new Date().toISOString().slice(0, 10);
    const filename = `moneydocs-${safeSlug || "transactions"}-${todaySlug}.xlsx`;

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[transactions export error]:", error);
    return NextResponse.json(
      { error: "Failed to generate Excel export." },
      { status: 500 }
    );
  }
}
