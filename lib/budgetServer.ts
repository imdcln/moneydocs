import mongoose from "mongoose";
import Budget from "@/models/Budget";
import { BudgetPeriodType, getNextPeriodRange } from "@/lib/budgetUtils";

/**
 * Safely computes the "YYYY-MM" monthYear for a budget period.
 * Uses the midpoint of startDate and endDate to ensure timezone shifts
 * (e.g. UTC+8 00:00:00 being stored as 16:00:00 UTC of prior month's last day)
 * never cause the monthYear to fall into the wrong month.
 */
export function computeBudgetMonthYear(
  startDate: Date,
  endDate: Date,
  clientMonthYear?: string
): string {
  if (clientMonthYear && /^\d{4}-\d{2}$/.test(clientMonthYear)) {
    return clientMonthYear;
  }
  const midTime = startDate.getTime() + (endDate.getTime() - startDate.getTime()) / 2;
  const mid = new Date(midTime);
  return `${mid.getUTCFullYear()}-${String(mid.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * Automatically renews budgets marked "repeat this budget" whose time range has passed
 */
export async function processRepeatingBudgets(userId: mongoose.Types.ObjectId): Promise<void> {
  const now = new Date();
  const expiredRecurring = await Budget.find({
    userId,
    repeat: true,
    endDate: { $lt: now },
  });

  for (const b of expiredRecurring) {
    if (!b.startDate || !b.endDate) continue;

    // Atomically claim this expired budget so concurrent requests cannot duplicate it
    const claimed = await Budget.findOneAndUpdate(
      { _id: b._id, repeat: true },
      { $set: { repeat: false } },
      { new: false }
    );
    if (!claimed) continue;

    try {
      let currStart = new Date(b.startDate);
      let currEnd = new Date(b.endDate);
      const pType = (b.periodType as BudgetPeriodType) || "MONTH";

      while (currEnd < now) {
        const nextRange = getNextPeriodRange(pType, currStart, currEnd);
        currStart = nextRange.startDate;
        currEnd = nextRange.endDate;
        const nextMonthYear = computeBudgetMonthYear(currStart, currEnd);

        // Check if a budget already exists for this category/wallet/period
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const query: Record<string, any> = {
          userId,
        };
        if (b.category === "ALL_CATEGORIES" || b.category === "ALL") {
          query.category = { $in: ["ALL_CATEGORIES", "ALL"] };
        } else {
          query.category = b.category;
        }
        if (b.walletId) query.walletId = b.walletId;
        else query.walletId = { $in: [null, undefined] };
        if (b.subCategory) query.subCategory = b.subCategory;
        else query.subCategory = { $in: [null, ""] };

        if (pType === "MONTH") {
          query.periodType = { $in: ["MONTH", null, undefined] };
          query.monthYear = nextMonthYear;
        } else {
          query.periodType = pType;
          query.startDate = { $lte: new Date(currEnd.getTime() - 24 * 60 * 60 * 1000) };
          query.endDate = { $gte: new Date(currStart.getTime() + 24 * 60 * 60 * 1000) };
        }

        const existing = await Budget.findOne(query);
        if (!existing) {
          const isCurrentOrFuture = currEnd >= now;
          await Budget.create({
            userId,
            walletId: b.walletId,
            currency: b.currency,
            name: b.name,
            category: b.category,
            subCategory: b.subCategory,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            categories: (b as any).categories,
            amountLimit: b.amountLimit,
            monthYear: nextMonthYear,
            periodType: pType,
            startDate: currStart,
            endDate: currEnd,
            repeat: isCurrentOrFuture,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            order: (b as any).order ?? 0,
          });
        }
      }
    } catch (err) {
      // Restore repeat flag if renewal failed so it can retry on the next request
      await Budget.updateOne({ _id: b._id }, { $set: { repeat: true } }).catch(() => {});
      throw err;
    }
  }
}

/**
 * Tests whether a transaction matches a budget by category/subcategory/multi-category and wallet
 */
export function isTransactionMatchingBudget(
  tx: { category?: string; subCategory?: string; walletId?: unknown },
  budget: {
    category?: string;
    subCategory?: string;
    categories?: string[];
    walletId?: unknown;
  }
): boolean {
  // Check wallet match if budget is scoped to a wallet
  const bWallet =
    budget.walletId && typeof budget.walletId === "object"
      ? String((budget.walletId as { _id?: unknown })._id ?? "")
      : budget.walletId
      ? String(budget.walletId)
      : null;

  if (bWallet) {
    const txWallet = tx.walletId ? String(tx.walletId) : null;
    if (!txWallet || txWallet !== bWallet) {
      return false;
    }
  }

  // Multi-category matching — prefer new `categories` array, fall back to legacy fields
  const categoryKeys: string[] =
    budget.categories && budget.categories.length > 0
      ? budget.categories
      : budget.category === "ALL_CATEGORIES" || budget.category === "ALL"
      ? ["ALL_CATEGORIES"]
      : budget.subCategory
      ? [`${budget.category}:${budget.subCategory}`]
      : budget.category
      ? [budget.category]
      : ["ALL_CATEGORIES"];

  if (categoryKeys.includes("ALL_CATEGORIES") || categoryKeys.includes("ALL")) {
    return true;
  }

  return categoryKeys.some((key) => {
    const [parentId, childId] = key.split(":");
    if (childId) {
      return tx.category === parentId && tx.subCategory === childId;
    }
    return tx.category === parentId;
  });
}

/**
 * Filter query to retrieve active / running budgets for the dashboard and reports
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getRunningBudgetsQuery(userId: mongoose.Types.ObjectId, refDate = new Date()): Record<string, any> {
  const currentMonthYear = `${refDate.getFullYear()}-${String(refDate.getMonth() + 1).padStart(2, "0")}`;
  return {
    userId,
    $or: [
      { endDate: { $gte: refDate } },
      { endDate: { $in: [null, undefined] }, monthYear: { $gte: currentMonthYear } },
      { monthYear: currentMonthYear },
    ],
  };
}
