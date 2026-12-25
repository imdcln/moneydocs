import mongoose from "mongoose";
import Transaction from "@/models/Transaction";
import BalanceAdjustment from "@/models/BalanceAdjustment";
import SavingsPlan from "@/models/SavingsPlan";
import DeletedWalletHistory, { type IDeletedWalletPoint } from "@/models/DeletedWalletHistory";
import Wallet from "@/models/Wallet";
import User from "@/models/User";
import { CURRENCY_INFO, type SupportedCurrency, convertCurrency } from "@/lib/currency";
import { isLoanCategory, isClaimableCategory } from "@/lib/categories";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_HISTORY_POINTS = 365;
const DUST_EPSILON = 1e-6;

export interface BalanceHistoryPoint {
  /** Epoch milliseconds (strictly increasing) */
  t: number;
  /** Reconstructed total balance across non-excluded wallets in globalCurrency */
  balance: number;
  /** True if at least one manual balance adjustment occurred in this point/bucket */
  hasAdjustment?: boolean;
  /** True if a newly tracked wallet began contributing on this point/bucket */
  hasWalletAdded?: boolean;
  /** True if a tracked wallet was deleted on this point/bucket */
  hasWalletDeleted?: boolean;
}

export interface TotalBalanceHistory {
  points: BalanceHistoryPoint[];
  earliestAt: number | null;
  startingBalance: number;
  currentBalance: number;
  includedWalletCount: number;
  excludedWalletCount: number;
}

export interface WalletForBalanceHistory {
  _id: mongoose.Types.ObjectId | string;
  balance?: number;
  currency?: string;
  createdAt?: Date | string;
}

interface WalletDeltaEvent {
  timeMs: number;
  delta: number;
  kind: "TX" | "PAYMENT" | "ADJUSTMENT" | "TRANSFER" | "SAVINGS";
}

function startOfLocalDay(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function clampTimeMs(value: Date | string | undefined | null, fallbackMs: number, maxMs: number): number {
  if (!value) return fallbackMs;
  const parsed = new Date(value).getTime();
  if (!Number.isFinite(parsed)) return fallbackMs;
  return Math.min(parsed, maxMs);
}

function getCurrencyDecimals(currencyCode: string): number {
  const upper = (currencyCode || "IDR").toUpperCase();
  const normalized = upper === "NTD" ? "TWD" : upper;
  return CURRENCY_INFO[normalized as SupportedCurrency]?.decimals ?? 2;
}

function roundToCurrency(value: number, decimals: number): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, decimals);
  const rounded = Math.round(value * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function cleanDust(value: number): number {
  return Math.abs(value) < DUST_EPSILON ? 0 : value;
}

function downsamplePoints<
  T extends { t: number; balance: number; hasAdjustment?: boolean; hasWalletAdded?: boolean; hasWalletDeleted?: boolean }
>(points: T[], maxPoints: number): T[] {
  if (points.length <= maxPoints) return points;

  const result: T[] = [points[0]];
  const interior = points.slice(1, points.length - 1);
  const bucketCount = maxPoints - 2;
  const bucketSize = interior.length / bucketCount;

  for (let i = 0; i < bucketCount; i++) {
    const start = Math.floor(i * bucketSize);
    const end = Math.max(start + 1, Math.min(interior.length, Math.floor((i + 1) * bucketSize)));
    if (start >= interior.length) break;

    let hasAdjustment = false;
    let hasWalletAdded = false;
    let hasWalletDeleted = false;
    for (let j = start; j < end; j++) {
      if (interior[j].hasAdjustment) hasAdjustment = true;
      if (interior[j].hasWalletAdded) hasWalletAdded = true;
      if (interior[j].hasWalletDeleted) hasWalletDeleted = true;
    }

    const rep = interior[end - 1];
    result.push({
      ...rep,
      t: rep.t,
      balance: rep.balance,
      ...(hasAdjustment ? { hasAdjustment: true } : {}),
      ...(hasWalletAdded ? { hasWalletAdded: true } : {}),
      ...(hasWalletDeleted ? { hasWalletDeleted: true } : {}),
    });
  }

  result.push(points[points.length - 1]);
  return result;
}

/**
 * Reconstructs total balance history from the very beginning of tracked wallets
 * up to `now` WITHOUT creating any ghost transactions.
 *
 * Strategy (Backward Anchor Reconstruction):
 * - Anchors every active non-excluded wallet at its authoritative live `wallet.balance`.
 * - Walks backward through all real balance-changing events:
 *     1. Transactions (respecting loan/claimable/debt rules & avoiding double-counting converted debtPayments)
 *     2. Debt/loan/receivable payments & collections (`debtPayments`)
 *     3. Explicit `BalanceAdjustment` records (manual adjustments + silent transfers marked `excludeFromReport: true`)
 *     4. Savings plan goal transfers (`SavingsPlan.planTransfers`)
 * - Automatically recovers each wallet's implied starting balance even when no `initialBalance` was stored.
 * - Merges archived `DeletedWalletHistory` snapshots so deleted wallets remain visible in past history
 *   and cleanly step down to `0` on their deletion date (tagged `hasWalletDeleted`).
 * - Keeps historical curves untouched when a user adjusts a balance without creating a transaction,
 *   showing an honest step on the adjustment date.
 * - Reconstructs each wallet independently in its native currency before converting to `globalCurrency`.
 */
export async function computeTotalBalanceHistory({
  userId,
  includedWallets,
  excludedWalletCount,
  rates,
  globalCurrency,
  now = new Date(),
}: {
  userId?: mongoose.Types.ObjectId | string;
  includedWallets: WalletForBalanceHistory[];
  excludedWalletCount: number;
  rates: Record<string, number>;
  globalCurrency: string;
  now?: Date;
}): Promise<TotalBalanceHistory> {
  const decimals = getCurrencyDecimals(globalCurrency);
  const nowMs = now.getTime();
  const todayDay = startOfLocalDay(nowMs);

  let exactCurrentBalance = 0;
  for (const w of includedWallets) {
    exactCurrentBalance += convertCurrency(
      w.balance ?? 0,
      w.currency || "IDR",
      globalCurrency,
      rates
    );
  }
  const roundedCurrent = roundToCurrency(exactCurrentBalance, decimals);

  const validUserId =
    userId && mongoose.Types.ObjectId.isValid(String(userId))
      ? new mongoose.Types.ObjectId(String(userId))
      : null;

  const walletMap = new Map<string, { id: string; balance: number; currency: string; createdMs: number }>();
  const walletObjectIds: mongoose.Types.ObjectId[] = [];
  const walletEvents = new Map<string, WalletDeltaEvent[]>();

  for (const w of includedWallets) {
    const id = String(w._id);
    if (!mongoose.Types.ObjectId.isValid(id)) continue;
    walletMap.set(id, {
      id,
      balance: Number.isFinite(Number(w.balance)) ? Number(w.balance) : 0,
      currency: w.currency || "IDR",
      createdMs: clampTimeMs(w.createdAt, nowMs, nowMs),
    });
    walletObjectIds.push(new mongoose.Types.ObjectId(id));
    walletEvents.set(id, []);
  }

  // Fetch active wallet events and archived deleted wallet histories in parallel.
  // We query by walletId (not userId) so shared wallets include collaborator activity too,
  // and include debtPayments.walletId to capture repayments on walletless debts/receivables.
  const [transactions, adjustments, savingsPlans, deletedWalletDocs] = await Promise.all([
    walletObjectIds.length > 0
      ? Transaction.find({
          $or: [
            { walletId: { $in: walletObjectIds } },
            { "debtPayments.walletId": { $in: walletObjectIds } },
          ],
        })
          .select(
            "type amount currency category subCategory walletId date createdAt debtPayments.amount debtPayments.currency debtPayments.date debtPayments.walletId"
          )
          .lean()
      : Promise.resolve([]),
    walletObjectIds.length > 0
      ? BalanceAdjustment.find({ walletId: { $in: walletObjectIds } })
          .select("walletId currency delta createdAt source")
          .lean()
      : Promise.resolve([]),
    walletObjectIds.length > 0
      ? SavingsPlan.find({ "planTransfers.walletId": { $in: walletObjectIds } })
          .select("planTransfers.walletId planTransfers.convertedAmount planTransfers.walletCurrency planTransfers.transferredAt")
          .lean()
      : Promise.resolve([]),
    validUserId
      ? DeletedWalletHistory.find({ includedForUserIds: validUserId })
          .select("walletId currency originalCreatedAt deletedAt finalBalance points")
          .lean()
      : Promise.resolve([]),
  ]);

  if (walletObjectIds.length === 0 && deletedWalletDocs.length === 0) {
    return {
      points: [],
      earliestAt: null,
      startingBalance: 0,
      currentBalance: roundedCurrent,
      includedWalletCount: includedWallets.length,
      excludedWalletCount,
    };
  }

  // 1. Transactions & debtPayments
  for (const tx of transactions) {
    const hasDebtPayments = Array.isArray(tx.debtPayments) && tx.debtPayments.length > 0;
    const txWalletId = tx.walletId ? String(tx.walletId) : null;
    const txAmount = Number(tx.amount) || 0;
    const txCurrency = tx.currency || "IDR";
    const txTimeMs = clampTimeMs(tx.date ?? tx.createdAt, nowMs, nowMs);

    if (txWalletId && txAmount > 0) {
      const targetWallet = walletMap.get(txWalletId);
      if (targetWallet) {
        const amtInWalletCurr = convertCurrency(txAmount, txCurrency, targetWallet.currency, rates);
        let initialDelta = 0;

        if (tx.type === "INCOME") {
          // Converted claimables carry their balance impact in debtPayments (avoid double-counting).
          initialDelta = hasDebtPayments ? 0 : amtInWalletCurr;
        } else if (tx.type === "EXPENSE") {
          // Converted debts carry their balance impact in debtPayments (avoid double-counting).
          initialDelta = hasDebtPayments ? 0 : -amtInWalletCurr;
        } else if (tx.type === "DEBT") {
          initialDelta = isLoanCategory(tx.category, tx.subCategory) ? amtInWalletCurr : 0;
        } else if (tx.type === "RECEIVABLE") {
          initialDelta = !isClaimableCategory(tx.category, tx.subCategory) ? -amtInWalletCurr : 0;
        }

        if (initialDelta !== 0) {
          walletEvents.get(txWalletId)?.push({
            timeMs: txTimeMs,
            delta: initialDelta,
            kind: "TX",
          });
        }
      }
    }

    if (hasDebtPayments) {
      for (const p of tx.debtPayments!) {
        const pWalletId = p.walletId ? String(p.walletId) : null;
        const pAmount = Number(p.amount) || 0;
        if (!pWalletId || pAmount <= 0) continue;

        const pWallet = walletMap.get(pWalletId);
        if (!pWallet) continue;

        const pAmtInWalletCurr = convertCurrency(
          pAmount,
          p.currency || txCurrency,
          pWallet.currency,
          rates
        );

        let pDelta = 0;
        if (tx.type === "RECEIVABLE" || (tx.type === "INCOME" && hasDebtPayments)) {
          pDelta = pAmtInWalletCurr;
        } else if (tx.type === "DEBT" || (tx.type === "EXPENSE" && hasDebtPayments)) {
          pDelta = -pAmtInWalletCurr;
        }

        if (pDelta !== 0) {
          const pTimeMs = clampTimeMs(p.date ?? tx.date ?? tx.createdAt, txTimeMs, nowMs);
          walletEvents.get(pWalletId)?.push({
            timeMs: pTimeMs,
            delta: pDelta,
            kind: "PAYMENT",
          });
        }
      }
    }
  }

  // 2. Manual balance adjustments & silent wallet transfers (excludeFromReport: true)
  for (const adj of adjustments) {
    const wId = adj.walletId ? String(adj.walletId) : null;
    const rawDelta = Number(adj.delta);
    if (!wId || !Number.isFinite(rawDelta) || rawDelta === 0) continue;

    const targetWallet = walletMap.get(wId);
    if (!targetWallet) continue;

    const adjDelta = convertCurrency(
      rawDelta,
      adj.currency || targetWallet.currency,
      targetWallet.currency,
      rates
    );
    if (adjDelta === 0) continue;

    walletEvents.get(wId)?.push({
      timeMs: clampTimeMs(adj.createdAt, nowMs, nowMs),
      delta: adjDelta,
      kind: adj.source === "TRANSFER" ? "TRANSFER" : "ADJUSTMENT",
    });
  }

  // 3. Savings Plan transfers (modify wallet.balance directly without Transaction docs)
  for (const plan of savingsPlans) {
    for (const tr of plan.planTransfers || []) {
      const wId = tr.walletId ? String(tr.walletId) : null;
      const amt = Number(tr.convertedAmount);
      if (!wId || !Number.isFinite(amt) || amt === 0) continue;

      const targetWallet = walletMap.get(wId);
      if (!targetWallet) continue;

      const sDelta = convertCurrency(
        amt,
        tr.walletCurrency || targetWallet.currency,
        targetWallet.currency,
        rates
      );
      if (sDelta === 0) continue;

      walletEvents.get(wId)?.push({
        timeMs: clampTimeMs(tr.transferredAt, nowMs, nowMs),
        delta: sDelta,
        kind: "SAVINGS",
      });
    }
  }

  // 4. Backward anchor per active wallet: recover implied starting balance & aggregate daily deltas
  const walletStartDay = new Map<string, number>();
  const walletStartingBalance = new Map<string, number>();
  const dailyDeltasByWallet = new Map<string, Map<number, number>>();
  const criticalDays = new Set<number>([todayDay]);
  const adjustmentDays = new Set<number>();
  const walletDeletedDays = new Set<number>();

  let globalEarliestDay = todayDay;

  for (const [wId, w] of walletMap.entries()) {
    const events = walletEvents.get(wId) ?? [];
    let earliestMs = w.createdMs;
    let totalDelta = 0;
    const dayTotals = new Map<number, number>();

    for (const ev of events) {
      if (ev.timeMs < earliestMs) earliestMs = ev.timeMs;
      totalDelta += ev.delta;

      const day = startOfLocalDay(ev.timeMs);
      dayTotals.set(day, (dayTotals.get(day) ?? 0) + ev.delta);
      criticalDays.add(day);
      if (ev.kind === "ADJUSTMENT") {
        adjustmentDays.add(day);
      }
    }

    const startDay = Math.min(startOfLocalDay(earliestMs), todayDay);
    walletStartDay.set(wId, startDay);
    walletStartingBalance.set(wId, cleanDust(w.balance - totalDelta));
    dailyDeltasByWallet.set(wId, dayTotals);
    criticalDays.add(startDay);

    if (startDay < globalEarliestDay) {
      globalEarliestDay = startDay;
    }
  }

  // 5. Prepare archived deleted wallets to merge chronologically into the timeline
  interface PreparedDeletedWallet {
    id: string;
    currency: string;
    startDay: number;
    deleteDay: number;
    startBalance: number;
    endBalanceByDay: Map<number, number>;
  }

  const deletedWallets: PreparedDeletedWallet[] = [];

  for (let i = 0; i < deletedWalletDocs.length; i++) {
    const dw = deletedWalletDocs[i];
    const pts = Array.isArray(dw.points) ? [...dw.points].sort((a, b) => a.t - b.t) : [];
    const createdMs = clampTimeMs(dw.originalCreatedAt, nowMs, nowMs);
    const deletedMs = clampTimeMs(dw.deletedAt, nowMs, nowMs);
    const firstPtMs = pts.length > 0 ? clampTimeMs(new Date(pts[0].t), createdMs, nowMs) : createdMs;

    const startDay = Math.min(startOfLocalDay(Math.min(createdMs, firstPtMs)), todayDay);
    const deleteDay = Math.min(startOfLocalDay(deletedMs), todayDay);
    const startBalance = pts.length > 0 ? Number(pts[0].balance) || 0 : Number(dw.finalBalance) || 0;

    const endBalanceByDay = new Map<number, number>();
    for (const pt of pts) {
      const ptDay = Math.min(startOfLocalDay(pt.t), todayDay);
      if (ptDay < deleteDay) {
        endBalanceByDay.set(ptDay, Number(pt.balance) || 0);
        criticalDays.add(ptDay);
      }
      if (pt.hasAdjustment) {
        adjustmentDays.add(ptDay);
      }
    }

    criticalDays.add(startDay);
    criticalDays.add(deleteDay);
    walletDeletedDays.add(deleteDay);

    if (startDay < globalEarliestDay) {
      globalEarliestDay = startDay;
    }

    deletedWallets.push({
      id: `deleted:${String(dw.walletId || i)}:${i}`,
      currency: dw.currency || "IDR",
      startDay,
      deleteDay,
      startBalance,
      endBalanceByDay,
    });
  }

  const sortedDays = Array.from(criticalDays).sort((a, b) => a - b);
  const runningActiveByWallet = new Map<string, number>();
  const runningDeletedByWallet = new Map<string, number>();
  const points: BalanceHistoryPoint[] = [];

  const sumRunningToGlobal = (): number => {
    let total = 0;
    for (const [wId, nativeBal] of runningActiveByWallet.entries()) {
      const w = walletMap.get(wId);
      if (!w) continue;
      total += convertCurrency(nativeBal, w.currency, globalCurrency, rates);
    }
    for (const dw of deletedWallets) {
      const nativeBal = runningDeletedByWallet.get(dw.id);
      if (nativeBal === undefined || nativeBal === 0) continue;
      total += convertCurrency(nativeBal, dw.currency, globalCurrency, rates);
    }
    return total;
  };

  const pushPoint = (pt: BalanceHistoryPoint) => {
    const prev = points[points.length - 1];
    const safeT = prev ? Math.max(pt.t, prev.t + 1) : pt.t;
    points.push({ ...pt, t: safeT });
  };

  for (const day of sortedDays) {
    let addedWalletOnDay = false;
    let deletedWalletOnDay = false;

    for (const [wId, startDay] of walletStartDay.entries()) {
      if (startDay === day) {
        runningActiveByWallet.set(wId, walletStartingBalance.get(wId) ?? 0);
        if (day > globalEarliestDay) {
          addedWalletOnDay = true;
        }
      }
    }

    for (const dw of deletedWallets) {
      if (dw.startDay === day) {
        runningDeletedByWallet.set(dw.id, dw.startBalance);
        if (day > globalEarliestDay) {
          addedWalletOnDay = true;
        }
      }
    }

    // Emit true starting balance anchor at the start of the earliest tracked day
    // so day-1 transactions or same-day wallet deletions don't hide the opening balance.
    const preEventRounded =
      day === globalEarliestDay ? roundToCurrency(sumRunningToGlobal(), decimals) : null;

    if (day === globalEarliestDay && preEventRounded !== null) {
      pushPoint({
        t: day,
        balance: preEventRounded,
      });
    }

    let dayHadDelta = false;
    for (const [wId, dayTotals] of dailyDeltasByWallet.entries()) {
      const d = dayTotals.get(day);
      if (d !== undefined && d !== 0 && runningActiveByWallet.has(wId)) {
        runningActiveByWallet.set(wId, cleanDust((runningActiveByWallet.get(wId) ?? 0) + d));
        dayHadDelta = true;
      }
    }

    for (const dw of deletedWallets) {
      if (day >= dw.startDay && day < dw.deleteDay) {
        const endBal = dw.endBalanceByDay.get(day);
        if (endBal !== undefined) {
          runningDeletedByWallet.set(dw.id, endBal);
          dayHadDelta = true;
        }
      }
      if (day === dw.deleteDay) {
        runningDeletedByWallet.set(dw.id, 0);
        deletedWalletOnDay = true;
        dayHadDelta = true;
      }
    }

    const isToday = day === todayDay;
    const hasAdj = adjustmentDays.has(day);
    const afterRounded = isToday
      ? roundedCurrent
      : roundToCurrency(sumRunningToGlobal(), decimals);

    if (day === globalEarliestDay) {
      if (isToday) {
        pushPoint({
          t: Math.max(day + 1, nowMs),
          balance: roundedCurrent,
          ...(hasAdj ? { hasAdjustment: true } : {}),
          ...(deletedWalletOnDay ? { hasWalletDeleted: true } : {}),
        });
      } else if (dayHadDelta && (afterRounded !== preEventRounded || deletedWalletOnDay)) {
        pushPoint({
          t: Math.min(day + DAY_MS - 1, nowMs),
          balance: afterRounded,
          ...(hasAdj ? { hasAdjustment: true } : {}),
          ...(deletedWalletOnDay ? { hasWalletDeleted: true } : {}),
        });
      }
    } else {
      pushPoint({
        t: isToday ? nowMs : Math.min(day + DAY_MS - 1, nowMs),
        balance: afterRounded,
        ...(hasAdj ? { hasAdjustment: true } : {}),
        ...(addedWalletOnDay ? { hasWalletAdded: true } : {}),
        ...(deletedWalletOnDay ? { hasWalletDeleted: true } : {}),
      });
    }
  }

  // Safety guarantee: always have at least two points for smooth chart rendering
  if (points.length === 1) {
    const only = points[0];
    points.unshift({ t: Math.max(0, only.t - DAY_MS), balance: only.balance });
  }

  const finalPoints = downsamplePoints(points, MAX_HISTORY_POINTS);

  return {
    points: finalPoints,
    earliestAt: finalPoints.length > 0 ? finalPoints[0].t : null,
    startingBalance: finalPoints.length > 0 ? finalPoints[0].balance : roundedCurrent,
    currentBalance: roundedCurrent,
    includedWalletCount: walletMap.size,
    excludedWalletCount,
  };
}

/**
 * Archives a wallet's native-currency historical balance timeline into `DeletedWalletHistory`
 * right before the wallet and its transactions/adjustments are deleted.
 * Also preserves cross-wallet `debtPayments` targeting surviving wallets so their historical
 * curves don't drift when the parent transaction is cascade-deleted.
 */
export async function archiveDeletedWalletHistory({
  wallet,
  actorUserId,
  rates,
  now = new Date(),
}: {
  wallet: {
    _id: mongoose.Types.ObjectId | string;
    userId: mongoose.Types.ObjectId | string;
    name: string;
    currency?: string;
    balance?: number;
    excludeFromTotal?: boolean;
    createdAt?: Date | string;
    sharedWith?: Array<{
      email: string;
      status: string;
      excludeFromTotal?: boolean;
    }>;
  };
  actorUserId: mongoose.Types.ObjectId | string;
  rates: Record<string, number>;
  now?: Date;
}): Promise<void> {
  const walletObjectId = new mongoose.Types.ObjectId(String(wallet._id));
  const walletIdStr = String(walletObjectId);
  const walletCurrency = wallet.currency || "IDR";
  const decimals = getCurrencyDecimals(walletCurrency);
  const currentBalance = Number.isFinite(Number(wallet.balance)) ? Number(wallet.balance) : 0;
  const nowMs = now.getTime();
  const deleteDay = startOfLocalDay(nowMs);

  // Determine which users had this wallet included in their Total Balance
  const includedForUserIdSet = new Set<string>();
  if (!wallet.excludeFromTotal) {
    includedForUserIdSet.add(String(wallet.userId));
  }

  const includedSharedEmails = (wallet.sharedWith || [])
    .filter((m) => m.status === "ACCEPTED" && !m.excludeFromTotal)
    .map((m) => m.email.toLowerCase().trim())
    .filter(Boolean);

  if (includedSharedEmails.length > 0) {
    const memberUsers = (await User.find({ email: { $in: includedSharedEmails } })
      .select("_id")
      .lean()) as Array<{ _id: mongoose.Types.ObjectId }>;
    for (const u of memberUsers) {
      includedForUserIdSet.add(String(u._id));
    }
  }

  // Fetch all events for this wallet (plus transactions belonging to it so we can preserve cross-wallet debtPayments)
  const [transactions, adjustments, savingsPlans] = await Promise.all([
    Transaction.find({
      $or: [
        { walletId: walletObjectId },
        { "debtPayments.walletId": walletObjectId },
      ],
    })
      .select(
        "type amount currency category subCategory walletId date createdAt debtPayments.amount debtPayments.currency debtPayments.date debtPayments.walletId"
      )
      .lean(),
    BalanceAdjustment.find({ walletId: walletObjectId })
      .select("walletId currency delta createdAt source")
      .lean(),
    SavingsPlan.find({ "planTransfers.walletId": walletObjectId })
      .select("planTransfers.walletId planTransfers.convertedAmount planTransfers.walletCurrency planTransfers.transferredAt")
      .lean(),
  ]);

  const events: WalletDeltaEvent[] = [];
  const crossWalletRepayments: Array<{
    targetWalletId: string;
    amount: number;
    currency: string;
    date: Date;
    sign: 1 | -1;
  }> = [];

  for (const tx of transactions) {
    const hasDebtPayments = Array.isArray(tx.debtPayments) && tx.debtPayments.length > 0;
    const txWalletId = tx.walletId ? String(tx.walletId) : null;
    const txAmount = Number(tx.amount) || 0;
    const txCurrency = tx.currency || "IDR";
    const txTimeMs = clampTimeMs(tx.date ?? tx.createdAt, nowMs, nowMs);

    if (txWalletId === walletIdStr && txAmount > 0) {
      const amtInWalletCurr = convertCurrency(txAmount, txCurrency, walletCurrency, rates);
      let initialDelta = 0;

      if (tx.type === "INCOME") {
        initialDelta = hasDebtPayments ? 0 : amtInWalletCurr;
      } else if (tx.type === "EXPENSE") {
        initialDelta = hasDebtPayments ? 0 : -amtInWalletCurr;
      } else if (tx.type === "DEBT") {
        initialDelta = isLoanCategory(tx.category, tx.subCategory) ? amtInWalletCurr : 0;
      } else if (tx.type === "RECEIVABLE") {
        initialDelta = !isClaimableCategory(tx.category, tx.subCategory) ? -amtInWalletCurr : 0;
      }

      if (initialDelta !== 0) {
        events.push({ timeMs: txTimeMs, delta: initialDelta, kind: "TX" });
      }
    }

    if (hasDebtPayments) {
      for (const p of tx.debtPayments!) {
        const pWalletId = p.walletId ? String(p.walletId) : null;
        const pAmount = Number(p.amount) || 0;
        if (!pWalletId || pAmount <= 0) continue;

        let sign: 1 | -1 | 0 = 0;
        if (tx.type === "RECEIVABLE" || (tx.type === "INCOME" && hasDebtPayments)) {
          sign = 1;
        } else if (tx.type === "DEBT" || (tx.type === "EXPENSE" && hasDebtPayments)) {
          sign = -1;
        }
        if (sign === 0) continue;

        const pDate = p.date ? new Date(p.date) : new Date(txTimeMs);

        if (pWalletId === walletIdStr) {
          const pAmtInWalletCurr = convertCurrency(
            pAmount,
            p.currency || txCurrency,
            walletCurrency,
            rates
          );
          events.push({
            timeMs: clampTimeMs(pDate, txTimeMs, nowMs),
            delta: sign * pAmtInWalletCurr,
            kind: "PAYMENT",
          });
        } else if (txWalletId === walletIdStr && mongoose.Types.ObjectId.isValid(pWalletId)) {
          // Parent tx is about to be cascade-deleted, so preserve the repayment's historical delta on the surviving wallet.
          crossWalletRepayments.push({
            targetWalletId: pWalletId,
            amount: pAmount,
            currency: p.currency || txCurrency,
            date: pDate,
            sign,
          });
        }
      }
    }
  }

  // Persist cross-wallet repayment deltas on surviving wallets (does NOT alter their live balance)
  if (crossWalletRepayments.length > 0) {
    const survivingIds = [...new Set(crossWalletRepayments.map((r) => r.targetWalletId))].map(
      (id) => new mongoose.Types.ObjectId(id)
    );
    const survivingWallets = await Wallet.find({ _id: { $in: survivingIds } })
      .select("_id name currency")
      .lean();
    const survivingMap = new Map(survivingWallets.map((sw) => [String(sw._id), sw]));

    const preservedAdjustments = crossWalletRepayments
      .map((r) => {
        const sw = survivingMap.get(r.targetWalletId);
        if (!sw) return null;
        const delta = r.sign * convertCurrency(r.amount, r.currency, sw.currency || "IDR", rates);
        if (Math.abs(delta) < DUST_EPSILON) return null;
        return {
          userId: new mongoose.Types.ObjectId(String(actorUserId)),
          walletId: sw._id,
          walletName: sw.name,
          currency: sw.currency || "IDR",
          previousBalance: 0,
          newBalance: 0,
          delta,
          note: `Preserved repayment after "${wallet.name}" was deleted`,
          source: "TRANSFER" as const,
          createdAt: r.date,
          updatedAt: r.date,
        };
      })
      .filter((doc): doc is NonNullable<typeof doc> => doc !== null);

    if (preservedAdjustments.length > 0) {
      await BalanceAdjustment.insertMany(preservedAdjustments);
    }
  }

  if (includedForUserIdSet.size === 0) {
    return;
  }

  for (const adj of adjustments) {
    const rawDelta = Number(adj.delta);
    if (!Number.isFinite(rawDelta) || rawDelta === 0) continue;
    const adjDelta = convertCurrency(
      rawDelta,
      adj.currency || walletCurrency,
      walletCurrency,
      rates
    );
    if (adjDelta === 0) continue;
    events.push({
      timeMs: clampTimeMs(adj.createdAt, nowMs, nowMs),
      delta: adjDelta,
      kind: adj.source === "TRANSFER" ? "TRANSFER" : "ADJUSTMENT",
    });
  }

  for (const plan of savingsPlans) {
    for (const tr of plan.planTransfers || []) {
      if (String(tr.walletId) !== walletIdStr) continue;
      const amt = Number(tr.convertedAmount);
      if (!Number.isFinite(amt) || amt === 0) continue;
      const sDelta = convertCurrency(
        amt,
        tr.walletCurrency || walletCurrency,
        walletCurrency,
        rates
      );
      if (sDelta === 0) continue;
      events.push({
        timeMs: clampTimeMs(tr.transferredAt, nowMs, nowMs),
        delta: sDelta,
        kind: "SAVINGS",
      });
    }
  }

  // Reconstruct this single wallet's native-currency timeline
  let earliestMs = clampTimeMs(wallet.createdAt, nowMs, nowMs);
  let totalDelta = 0;
  const dayTotals = new Map<number, number>();
  const adjDays = new Set<number>();

  for (const ev of events) {
    if (ev.timeMs < earliestMs) earliestMs = ev.timeMs;
    totalDelta += ev.delta;
    const day = startOfLocalDay(ev.timeMs);
    dayTotals.set(day, (dayTotals.get(day) ?? 0) + ev.delta);
    if (ev.kind === "ADJUSTMENT") adjDays.add(day);
  }

  const startDay = Math.min(startOfLocalDay(earliestMs), deleteDay);
  const startingBalance = cleanDust(currentBalance - totalDelta);

  const criticalDays = new Set<number>([startDay, deleteDay, ...dayTotals.keys()]);
  const sortedDays = Array.from(criticalDays).sort((a, b) => a - b);

  let running = startingBalance;
  const nativePoints: IDeletedWalletPoint[] = [];

  for (const day of sortedDays) {
    const preRounded = day === startDay ? roundToCurrency(running, decimals) : null;
    if (day === startDay && preRounded !== null) {
      nativePoints.push({
        t: day,
        balance: preRounded,
        ...(adjDays.has(day) && day === deleteDay ? { hasAdjustment: true } : {}),
      });
    }

    const d = dayTotals.get(day);
    if (d !== undefined && d !== 0) {
      running = cleanDust(running + d);
    }

    const isDelDay = day === deleteDay;
    const afterRounded = isDelDay
      ? roundToCurrency(currentBalance, decimals)
      : roundToCurrency(running, decimals);

    if (day === startDay) {
      if (!isDelDay && d !== undefined && afterRounded !== preRounded) {
        nativePoints.push({
          t: Math.min(day + DAY_MS - 1, nowMs),
          balance: afterRounded,
          ...(adjDays.has(day) ? { hasAdjustment: true } : {}),
        });
      }
    } else if (!isDelDay) {
      nativePoints.push({
        t: Math.min(day + DAY_MS - 1, nowMs),
        balance: afterRounded,
        ...(adjDays.has(day) ? { hasAdjustment: true } : {}),
      });
    }
  }

  const finalPoints = downsamplePoints(nativePoints, MAX_HISTORY_POINTS);

  await DeletedWalletHistory.create({
    walletId: walletObjectId,
    userId: new mongoose.Types.ObjectId(String(wallet.userId)),
    walletName: wallet.name,
    currency: walletCurrency,
    originalCreatedAt: new Date(earliestMs),
    deletedAt: now,
    finalBalance: roundToCurrency(currentBalance, decimals),
    includedForUserIds: Array.from(includedForUserIdSet).map(
      (id) => new mongoose.Types.ObjectId(id)
    ),
    points: finalPoints,
  });
}
