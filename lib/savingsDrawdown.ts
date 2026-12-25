import mongoose from "mongoose";
import SavingsPlan, { type SafetyFloorMode, type SavingsActivityType } from "@/models/SavingsPlan";
import Wallet from "@/models/Wallet";
import User from "@/models/User";
import Notification from "@/models/Notification";
import { getExchangeRates, convertCurrency, getCurrencyDisplayCode } from "@/lib/currency";
import { getCurrencyDecimals } from "@/lib/savingsPlanUtils";

export interface SavingsDrawdownResult {
  drawdownOccurred: boolean;
  previousLocked: number;
  newLocked: number;
  drawdownAmount: number;
  totalScopedBalance: number;
  notice?: string;
}

/**
 * Computes the user's total scoped wallet balance in `planCurrency`.
 * If `includedWalletIds` is empty, all non-archived owned/accepted wallets are included.
 */
export async function computeTotalScopedBalance(
  userId: mongoose.Types.ObjectId,
  userEmail: string | undefined,
  includedWalletIds: mongoose.Types.ObjectId[],
  planCurrency: string
): Promise<number> {
  const walletQuery: Record<string, unknown> = {
    archived: { $ne: true },
    $or: [
      { userId },
      ...(userEmail
        ? [{ sharedWith: { $elemMatch: { email: userEmail.toLowerCase(), status: "ACCEPTED" } } }]
        : []),
    ],
  };

  if (includedWalletIds.length > 0) {
    walletQuery._id = { $in: includedWalletIds };
  }

  const wallets = await Wallet.find(walletQuery).select("balance currency").lean();
  const rates = await getExchangeRates("IDR");
  const decimals = getCurrencyDecimals(planCurrency);
  const factor = Math.pow(10, decimals);

  let total = 0;
  for (const w of wallets) {
    total += convertCurrency(w.balance || 0, w.currency || "IDR", planCurrency, rates);
  }
  return Math.round(total * factor) / factor;
}

/**
 * Enforces Option A Auto-Drawdown: `lockedSavings <= totalScopedBalance`.
 * If total scoped balance drops below locked savings, automatically reduces lockedSavings,
 * records an activity log entry on SavingsPlan, and creates a calm Notification.
 */
export async function enforceLockedSavingsDrawdown(
  userId: mongoose.Types.ObjectId | string,
  options?: { reason?: string; walletId?: mongoose.Types.ObjectId | string; walletName?: string }
): Promise<SavingsDrawdownResult | null> {
  const uid = typeof userId === "string" ? new mongoose.Types.ObjectId(userId) : userId;
  const planDoc = await SavingsPlan.findOne({ userId: uid });
  if (!planDoc) return null;

  const userDoc = (await User.findById(uid).select("email").lean()) as { email?: string } | null;
  const planCurrency = planDoc.currency || "TWD";
  const displayCode = getCurrencyDisplayCode(planCurrency);
  const decimals = getCurrencyDecimals(planCurrency);
  const factor = Math.pow(10, decimals);
  const roundVal = (n: number) => Math.round(n * factor) / factor;

  const totalScopedBalance = await computeTotalScopedBalance(
    uid,
    userDoc?.email,
    planDoc.includedWalletIds || [],
    planCurrency
  );

  const currentLocked = Math.max(0, roundVal(planDoc.lockedSavings || 0));
  if (currentLocked <= Math.max(0, totalScopedBalance)) {
    return {
      drawdownOccurred: false,
      previousLocked: currentLocked,
      newLocked: currentLocked,
      drawdownAmount: 0,
      totalScopedBalance,
    };
  }

  const newLocked = Math.max(0, roundVal(totalScopedBalance));
  const drawdownAmount = roundVal(currentLocked - newLocked);
  const reasonText = options?.reason || "recent activity";
  const notice = `Locked savings adjusted (${currentLocked.toLocaleString()} → ${newLocked.toLocaleString()} ${displayCode}): ${reasonText} brought your scoped balance to ${newLocked.toLocaleString()} ${displayCode}, using ${drawdownAmount.toLocaleString()} ${displayCode} from locked savings.`;

  planDoc.lockedSavings = newLocked;
  planDoc.activityLogs.unshift({
    _id: new mongoose.Types.ObjectId(),
    type: "AUTO_DRAWDOWN",
    title: "Locked savings adjusted",
    message: notice,
    amount: drawdownAmount,
    previousAmount: currentLocked,
    newAmount: newLocked,
    walletId: options?.walletId ? new mongoose.Types.ObjectId(String(options.walletId)) : undefined,
    walletName: options?.walletName,
    createdAt: new Date(),
  });
  if (planDoc.activityLogs.length > 100) {
    planDoc.activityLogs = planDoc.activityLogs.slice(0, 100);
  }
  await planDoc.save();

  await Notification.create({
    userId: uid,
    type: "GENERAL",
    title: "Locked Savings Adjusted",
    message: notice,
    link: "/account/savings-plan",
    metadata: {
      previousLocked: currentLocked,
      newLocked,
      drawdownAmount,
      currency: planCurrency,
    },
  }).catch(() => {});

  return {
    drawdownOccurred: true,
    previousLocked: currentLocked,
    newLocked,
    drawdownAmount,
    totalScopedBalance,
    notice,
  };
}

export async function appendSavingsActivityLog(
  userId: mongoose.Types.ObjectId | string,
  entry: {
    type: SavingsActivityType;
    title: string;
    message: string;
    amount?: number;
    previousAmount?: number;
    newAmount?: number;
    walletId?: mongoose.Types.ObjectId | string;
    walletName?: string;
  }
) {
  const uid = typeof userId === "string" ? new mongoose.Types.ObjectId(userId) : userId;
  await SavingsPlan.updateOne(
    { userId: uid },
    {
      $push: {
        activityLogs: {
          $each: [
            {
              _id: new mongoose.Types.ObjectId(),
              ...entry,
              walletId: entry.walletId ? new mongoose.Types.ObjectId(String(entry.walletId)) : undefined,
              createdAt: new Date(),
            },
          ],
          $position: 0,
          $slice: 100,
        },
      },
    }
  );
}

export type { SafetyFloorMode };

export interface SavingsBalanceGuardResult {
  allowed: boolean;
  mode: SafetyFloorMode;
  requiresConfirm?: boolean;
  warning?: string;
  error?: string;
  shortfall?: number;
  projectedBalance?: number;
  expectedMinimum?: number;
  currency?: string;
}

/**
 * Resolves the active Safety Floor alert mode, gracefully mapping legacy plans
 * that only stored `preventBelowExpectedBalance`.
 */
export function resolveSafetyFloorMode(settings?: {
  safetyFloorMode?: SafetyFloorMode | string;
  preventBelowExpectedBalance?: boolean;
}): SafetyFloorMode {
  const mode = settings?.safetyFloorMode;
  if (mode === "OFF" || mode === "WARN" || mode === "CONFIRM") {
    return mode;
  }
  return settings?.preventBelowExpectedBalance ? "CONFIRM" : "WARN";
}

/**
 * Evaluates whether a proposed set of wallet balance deltas (in each wallet's currency)
 * would drop the user's total scoped balance below `Safety Floor + Claimables`.
 *
 * - OFF: never warns or prompts.
 * - WARN (default): always allows saving and returns a calm warning message.
 * - CONFIRM: returns `requiresConfirm: true` unless `options.confirmBelowFloor` is true,
 *   so users get a mindful pause without ever being dead-end blocked from logging real spending.
 */
export async function checkSavingsBalanceGuard(
  userId: mongoose.Types.ObjectId | string,
  walletDeltas: Array<{ walletId: string; walletCurrency: string; delta: number }>,
  options?: { confirmBelowFloor?: boolean }
): Promise<SavingsBalanceGuardResult> {
  const uid = typeof userId === "string" ? new mongoose.Types.ObjectId(userId) : userId;
  const planDoc = await SavingsPlan.findOne({ userId: uid }).lean();
  if (!planDoc) {
    return { allowed: true, mode: "OFF" };
  }

  const mode = resolveSafetyFloorMode(planDoc.settings);
  if (mode === "OFF") {
    return { allowed: true, mode };
  }

  const includedIds = (planDoc.includedWalletIds || []).map((id) => String(id));
  const planCurrency = planDoc.currency || "TWD";
  const displayCode = getCurrencyDisplayCode(planCurrency);
  const decimals = getCurrencyDecimals(planCurrency);
  const factor = Math.pow(10, decimals);
  const roundVal = (n: number) => Math.round(n * factor) / factor;

  const rates = await getExchangeRates("IDR");
  let netDeltaInPlanCurrency = 0;

  for (const item of walletDeltas) {
    if (!item.walletId || item.delta === 0) continue;
    const isInScope = includedIds.length === 0 || includedIds.includes(String(item.walletId));
    if (!isInScope) continue;
    netDeltaInPlanCurrency += convertCurrency(item.delta, item.walletCurrency || "IDR", planCurrency, rates);
  }

  netDeltaInPlanCurrency = roundVal(netDeltaInPlanCurrency);
  if (netDeltaInPlanCurrency >= 0) {
    return { allowed: true, mode };
  }

  const userDoc = (await User.findById(uid).select("email").lean()) as { email?: string } | null;
  const totalScopedBalance = await computeTotalScopedBalance(
    uid,
    userDoc?.email,
    planDoc.includedWalletIds || [],
    planCurrency
  );

  const threshold = roundVal(
    (planDoc.minimumBalanceThreshold || 0) + (planDoc.surplusTriggerThreshold || 0)
  );
  const claimedTotal = roundVal(
    (planDoc.claimedAllocations || []).reduce(
      (sum, c) => sum + Math.max(0, (c.amount || 0) - (c.spentAmount || 0)),
      0
    )
  );
  const expectedMinimum = roundVal(threshold + claimedTotal);
  const projectedBalance = roundVal(totalScopedBalance + netDeltaInPlanCurrency);

  if (projectedBalance < expectedMinimum) {
    const shortfall = roundVal(expectedMinimum - projectedBalance);
    const label = claimedTotal > 0 ? "Safety Floor + Claimables" : "Safety Floor";

    if (mode === "CONFIRM" && !options?.confirmBelowFloor) {
      const promptMsg = `This change brings your scoped balance to ${projectedBalance.toLocaleString()} ${displayCode} — ${shortfall.toLocaleString()} ${displayCode} below your ${label} (${expectedMinimum.toLocaleString()} ${displayCode}). Save anyway?`;
      return {
        allowed: false,
        mode,
        requiresConfirm: true,
        error: promptMsg,
        warning: promptMsg,
        shortfall,
        projectedBalance,
        expectedMinimum,
        currency: planCurrency,
      };
    }

    const warningMsg = `Heads up: scoped balance (${projectedBalance.toLocaleString()} ${displayCode}) is ${shortfall.toLocaleString()} ${displayCode} below your ${label} (${expectedMinimum.toLocaleString()} ${displayCode}).`;
    return {
      allowed: true,
      mode,
      warning: warningMsg,
      shortfall,
      projectedBalance,
      expectedMinimum,
      currency: planCurrency,
    };
  }

  return { allowed: true, mode };
}
