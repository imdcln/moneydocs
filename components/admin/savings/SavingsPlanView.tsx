"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  PiggyBank,
  SlidersHorizontal,
  TrendingUp,
  TrendingDown,
  Wallet as WalletIcon,
  CheckCircle2,
  Lock,
  Unlock,
  Calendar,
  ArrowRightLeft,
  Layers,
  AlertCircle,
  Info,
  RefreshCw,
  Edit3,
  Sparkles,
  Scale,
} from "lucide-react";
import { formatMoney, getCurrencyDisplayCode } from "@/lib/currency";
import { useToast } from "@/components/ui/Toast";
import SavingsPlanSetupWizard from "./SavingsPlanSetupWizard";
import TransferToWalletModal from "./TransferToWalletModal";
import SavingsMiniAiCard from "./SavingsMiniAiCard";
import type { SavingsPlanApiResponse, WalletOption } from "./SavingsPlanTypes";

interface SavingsPlanViewProps {
  wallets: WalletOption[];
  onWalletsRefresh?: () => void;
}

type SavingsSubTab = "OVERVIEW" | "ALLOCATIONS";

export default function SavingsPlanView({ wallets, onWalletsRefresh }: SavingsPlanViewProps) {
  const { toast } = useToast();
  const [data, setData] = useState<SavingsPlanApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<SavingsSubTab>("OVERVIEW");
  const [transferTarget, setTransferTarget] = useState<{
    allocationId?: string;
    targetLabel: string;
    amount: number;
  } | null>(null);

  const fetchPlan = useCallback(async () => {
    try {
      setError(null);
      const res = await fetch("/api/finance/savings-plan", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to load Savings Plan");
        return;
      }
      setData(json);
    } catch {
      setError("Network error while loading Savings Plan.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPlan();
  }, [fetchPlan]);

  if (loading) {
    return (
      <div className="w-full space-y-4 animate-pulse">
        <div className="money-card w-full p-5 bg-[#141519] border border-white/8 rounded-3xl h-56" />
        <div className="money-card w-full p-4 bg-[#141519] border border-white/8 rounded-2xl h-12" />
        <div className="money-card w-full p-5 bg-[#141519] border border-white/8 rounded-3xl h-44" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="money-card w-full p-6 bg-[#141519] border border-red-500/20 rounded-3xl text-center space-y-3">
        <AlertCircle className="w-8 h-8 text-red-400 mx-auto" />
        <p className="text-white font-semibold text-sm">
          {error || "Unable to load Savings Plan."}
        </p>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            fetchPlan();
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/8 hover:bg-white/12 text-white text-xs font-semibold transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  // First-time user pathway: do not auto-set a default plan
  if (
    !data.hasPlan ||
    !data.plan ||
    !data.period ||
    !data.evaluation ||
    !data.budgetComparison ||
    !data.allocationResult ||
    !data.overallTransferStatus
  ) {
    return (
      <SavingsPlanSetupWizard
        wallets={wallets}
        defaultCurrency={data.defaultCurrency || "TWD"}
        onCreated={() => {
          toast("Savings Plan created", "success");
          setLoading(true);
          fetchPlan();
        }}
      />
    );
  }

  const { plan, period, evaluation, budgetComparison, allocationResult, overallTransferStatus } = data;
  const currency = plan.currency || "TWD";
  const displayCode = getCurrencyDisplayCode(currency);

  const hasTransferredFunds =
    plan.planTransfers.length > 0 ||
    allocationResult.allocations.some((a) => a.transferredAmount > 0);

  const includedCount = plan.includedWalletIds?.length || 0;
  const walletScopeLabel =
    includedCount === 0
      ? "All Wallets"
      : `${includedCount} Wallet${includedCount === 1 ? "" : "s"}`;

  const budgetUsedPercent =
    budgetComparison.startingBudget > 0
      ? Math.min(
          100,
          Math.round((budgetComparison.budgetSpent / budgetComparison.startingBudget) * 100)
        )
      : 0;

  const thresholdUnlockPercent =
    evaluation.surplusTriggerThreshold > 0
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round((Math.max(0, evaluation.netSurplus) / evaluation.surplusTriggerThreshold) * 100)
          )
        )
      : 100;

  return (
    <div className="w-full space-y-4 animate-fade-in">
      {/* ── Top Hero Summary Card ─────────────────────────────────────────── */}
      <div className="money-card w-full p-5 bg-[#141519] border border-white/8 rounded-3xl shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: "var(--color-primary-subtle)",
                color: "var(--color-primary-light)",
                border: "1px solid var(--color-primary-border)",
              }}
            >
              <PiggyBank className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-white font-bold text-base truncate">{plan.name}</h2>
                {evaluation.isPlanTargetReached && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold">
                    <CheckCircle2 className="w-3 h-3" />
                    Target Reached
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5 flex-wrap">
                <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                <span>{period.label}</span>
                <span>•</span>
                <span>{period.daysRemaining}d left</span>
                <span>•</span>
                <span>{walletScopeLabel}</span>
              </div>
            </div>
          </div>

          <Link
            href="/account/savings-plan/edit"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/6 hover:bg-white/10 border border-white/10 text-slate-200 text-xs font-semibold transition-colors shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Edit</span>
          </Link>
        </div>

        {/* Saved vs Target + Trigger Threshold */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-3.5 rounded-2xl bg-white/4 border border-white/6 min-w-0">
            <p className="text-[11px] text-slate-400 font-medium">Saved / Goal</p>
            <p className="text-lg font-extrabold text-white mt-0.5 truncate">
              {formatMoney(evaluation.planSavedAmount, currency)}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5 truncate">
              of {formatMoney(evaluation.targetAmount, currency)}
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/4 border border-white/6 min-w-0">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] text-slate-400 font-medium">Trigger Gate</span>
              {evaluation.isTriggered ? (
                <Unlock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              )}
            </div>
            <p className="text-lg font-extrabold text-white mt-0.5 truncate">
              {evaluation.surplusTriggerThreshold > 0
                ? formatMoney(evaluation.surplusTriggerThreshold, currency)
                : `0 ${displayCode}`}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5 truncate">
              {evaluation.isTriggered
                ? "Unlocked"
                : evaluation.status === "NO_SURPLUS"
                ? "0 saved yet"
                : `Need ${formatMoney(evaluation.amountToTrigger, currency)}`}
            </p>
          </div>
        </div>

        {/* Main Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400 font-medium">Goal Progress</span>
            <span className="text-white font-bold">{evaluation.planPercentComplete}%</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-white/8 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${evaluation.planPercentComplete}%`,
                background: evaluation.isPlanTargetReached
                  ? "linear-gradient(90deg, #10b981, #34d399)"
                  : "var(--color-primary-gradient)",
              }}
            />
          </div>
        </div>

        {/* Optional Overall Plan Transfer Button */}
        {evaluation.isPlanTargetReached && !overallTransferStatus.isFullyTransferred && (
          <button
            type="button"
            onClick={() =>
              setTransferTarget({
                targetLabel: plan.name,
                amount: overallTransferStatus.remainingTransferable,
              })
            }
            className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-md transition-colors cursor-pointer"
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            <span>Transfer Goal to Wallet</span>
          </button>
        )}

        {/* Trigger Status & Surplus Change Helper Banner (Calm, Non-Punitive) */}
        {evaluation.status === "NO_SURPLUS" && (
          <div className="p-3.5 rounded-2xl bg-slate-800/70 border border-white/10 flex items-start gap-2.5 text-xs text-slate-300 leading-relaxed">
            <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <div className="space-y-1 min-w-0">
              <p>
                {evaluation.cumulativeIncome === 0 && evaluation.cumulativeExpenses === 0 ? (
                  <>
                    No income or expenses logged yet —{" "}
                    <strong className="text-white">0 {displayCode}</strong> currently saved.
                  </>
                ) : evaluation.cumulativeExpenses > evaluation.cumulativeIncome ? (
                  <>
                    Expenses currently exceed income —{" "}
                    <strong className="text-white">0 {displayCode}</strong> currently saved.
                    {evaluation.hasSurplusDecreased &&
                      " Net surplus decreased due to recent expenses."}
                  </>
                ) : (
                  <>
                    Expenses currently match income —{" "}
                    <strong className="text-white">0 {displayCode}</strong> currently saved.
                  </>
                )}
              </p>
              {hasTransferredFunds && (
                <p className="text-[11px] text-emerald-300/90">
                  Funds already transferred to a wallet remain untouched.
                </p>
              )}
            </div>
          </div>
        )}

        {evaluation.status === "BELOW_THRESHOLD" && (
          <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 space-y-2">
            <div className="flex items-start justify-between gap-2 text-xs">
              <div className="flex items-start gap-2.5 text-amber-100/90 leading-relaxed min-w-0">
                <Lock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <div className="space-y-1 min-w-0">
                  <p>
                    {evaluation.hasSurplusDecreased ? (
                      <>
                        Net surplus decreased due to recent expenses and is now below your{" "}
                        <strong>{formatMoney(evaluation.surplusTriggerThreshold, currency)}</strong>{" "}
                        trigger threshold — unmoved virtual savings reset to{" "}
                        <strong>0 {displayCode}</strong>.
                      </>
                    ) : (
                      <>
                        Progress stays at <strong>0 {displayCode}</strong> until net surplus reaches{" "}
                        <strong>{formatMoney(evaluation.surplusTriggerThreshold, currency)}</strong>.{" "}
                        <strong>{formatMoney(evaluation.amountToTrigger, currency)}</strong> more
                        needed.
                      </>
                    )}
                  </p>
                  {hasTransferredFunds && (
                    <p className="text-[11px] text-emerald-300/90">
                      Funds already transferred to a wallet remain untouched.
                    </p>
                  )}
                </div>
              </div>
              <span className="text-amber-300 font-bold shrink-0">{thresholdUnlockPercent}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-amber-500/20 overflow-hidden">
              <div
                className="h-full rounded-full bg-amber-400 transition-all duration-500"
                style={{ width: `${thresholdUnlockPercent}%` }}
              />
            </div>
          </div>
        )}

        {evaluation.status === "TRIGGERED" && evaluation.hasSurplusDecreased && (
          <div className="p-3.5 rounded-2xl bg-sky-500/10 border border-sky-500/20 flex items-start gap-2.5 text-xs text-sky-100/90 leading-relaxed">
            <Info className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
            <div className="space-y-1 min-w-0">
              <p>
                Net surplus decreased by{" "}
                <strong className="text-white">
                  {formatMoney(evaluation.surplusDropAmount, currency)}
                </strong>{" "}
                due to recent expenses — unmoved virtual savings adjusted to{" "}
                <strong className="text-white">
                  {formatMoney(evaluation.availableSavings, currency)}
                </strong>
                .
              </p>
              {hasTransferredFunds && (
                <p className="text-[11px] text-emerald-300/90">
                  Funds already transferred to a wallet remain untouched.
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── Full-Width Segmented Control: Overview | Allocations ──────────── */}
      <div className="grid grid-cols-2 w-full p-1 rounded-2xl bg-[#141519] border border-white/8">
        <button
          type="button"
          onClick={() => setSubTab("OVERVIEW")}
          className={`w-full py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center ${
            subTab === "OVERVIEW" ? "text-white shadow-sm" : "text-slate-400 hover:text-white"
          }`}
          style={
            subTab === "OVERVIEW"
              ? {
                  backgroundColor: "var(--color-primary-subtle)",
                  color: "var(--color-primary-light)",
                  border: "1px solid var(--color-primary-border)",
                }
              : undefined
          }
        >
          Overview &amp; Budgets
        </button>
        <button
          type="button"
          onClick={() => setSubTab("ALLOCATIONS")}
          className={`w-full py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
            subTab === "ALLOCATIONS" ? "text-white shadow-sm" : "text-slate-400 hover:text-white"
          }`}
          style={
            subTab === "ALLOCATIONS"
              ? {
                  backgroundColor: "var(--color-primary-subtle)",
                  color: "var(--color-primary-light)",
                  border: "1px solid var(--color-primary-border)",
                }
              : undefined
          }
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Allocations ({allocationResult.allocations.length})</span>
        </button>
      </div>

      {/* ── Sub-Tab Content ──────────────────────────────────────────────── */}
      {subTab === "OVERVIEW" ? (
        <div className="w-full space-y-4">
          {/* Mini AI Coach: Daily Pace & Preset Recommendations */}
          <SavingsMiniAiCard
            plan={plan}
            period={period}
            evaluation={evaluation}
            budgetComparison={budgetComparison}
          />

          {/* Cumulative Cashflow Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="money-card p-4 bg-[#141519] border border-white/8 rounded-2xl min-w-0">
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                <span>Cumulative Income</span>
                <TrendingUp className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              </div>
              <p className="text-base font-extrabold text-emerald-400 truncate">
                {formatMoney(evaluation.cumulativeIncome, currency)}
              </p>
            </div>

            <div className="money-card p-4 bg-[#141519] border border-white/8 rounded-2xl min-w-0">
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                <span>Cumulative Expenses</span>
                <TrendingDown className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              </div>
              <p className="text-base font-extrabold text-amber-300 truncate">
                {formatMoney(evaluation.cumulativeExpenses, currency)}
              </p>
            </div>
          </div>

          <div className="money-card w-full p-4 bg-[#141519] border border-white/8 rounded-2xl flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center">
                <Scale className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-semibold text-white">Net Surplus</p>
                <p className="text-[11px] text-slate-400">Income minus expenses</p>
              </div>
            </div>
            <p
              className={`text-lg font-extrabold ${
                evaluation.netSurplus > 0 ? "text-sky-400" : "text-slate-300"
              }`}
            >
              {formatMoney(Math.max(0, evaluation.netSurplus), currency)}
            </p>
          </div>

          {/* Starting vs. Ongoing / Remaining Budget Comparison */}
          <div className="money-card w-full p-5 bg-[#141519] border border-white/8 rounded-3xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-white font-bold text-sm">
                  Starting vs. Ongoing Budget
                </h3>
                <p className="text-[11px] text-slate-400">
                  Remaining {budgetComparison.daysRemaining}d in active period
                </p>
              </div>
              <Link
                href="/budgets"
                className="text-xs font-semibold hover:underline shrink-0"
                style={{ color: "var(--color-primary-light)" }}
              >
                Budgets →
              </Link>
            </div>

            {!budgetComparison.hasBudgets ? (
              <div className="p-4 rounded-2xl bg-white/4 border border-white/6 text-xs text-slate-400 flex items-center justify-between gap-3">
                <span>No active budgets found for this period.</span>
                <Link
                  href="/budgets"
                  className="px-3 py-1.5 rounded-xl bg-white/8 hover:bg-white/12 text-white font-semibold shrink-0"
                >
                  Set Budget
                </Link>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-2xl bg-white/4 border border-white/6 min-w-0">
                    <p className="text-[11px] text-slate-400 font-medium">Starting Budget</p>
                    <p className="text-base font-extrabold text-white mt-0.5 truncate">
                      {formatMoney(budgetComparison.startingBudget, currency)}
                    </p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      {budgetComparison.budgetCount} budget
                      {budgetComparison.budgetCount === 1 ? "" : "s"}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-white/4 border border-white/6 min-w-0">
                    <p className="text-[11px] text-slate-400 font-medium">Ongoing Remaining</p>
                    <p className="text-base font-extrabold text-emerald-400 mt-0.5 truncate">
                      {formatMoney(budgetComparison.ongoingRemainingBudget, currency)}
                    </p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      {budgetUsedPercent}% spent
                    </p>
                  </div>
                </div>

                <div className="h-2 w-full rounded-full bg-white/8 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      budgetUsedPercent >= 90 ? "bg-amber-400" : "bg-sky-400"
                    }`}
                    style={{ width: `${budgetUsedPercent}%` }}
                  />
                </div>
              </>
            )}
          </div>

          {/* Transfer History (if any) */}
          {plan.planTransfers.length > 0 && (
            <div className="money-card w-full p-5 bg-[#141519] border border-white/8 rounded-3xl space-y-3">
              <h3 className="text-white font-bold text-sm">Goal-Reached Wallet Transfers</h3>
              <div className="divide-y divide-white/5">
                {plan.planTransfers.slice(0, 5).map((t) => (
                  <div key={t._id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                        <WalletIcon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">
                          {t.allocationName || plan.name} → {t.walletName}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {new Date(t.transferredAt).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-emerald-400 shrink-0">
                      +{formatMoney(t.convertedAmount, t.walletCurrency)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* ── Allocations Sub-Tab ─────────────────────────────────────────── */
        <div className="w-full space-y-4">
          {allocationResult.rankGroups.length === 0 ? (
            <div className="money-card w-full p-7 bg-[#141519] border border-white/8 rounded-3xl text-center space-y-3">
              <div
                className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center"
                style={{
                  backgroundColor: "var(--color-primary-subtle)",
                  color: "var(--color-primary-light)",
                }}
              >
                <Sparkles className="w-6 h-6" />
              </div>
              <h3 className="text-white font-bold text-base">No Allocation Items Yet</h3>
              <p className="text-xs text-slate-400">
                Split your savings across prioritized goals with shared-rank percentage splits and
                overflow cascading.
              </p>
              <Link
                href="/account/savings-plan/allocations"
                className="w-full py-2.5 px-4 rounded-xl text-white text-xs font-bold shadow-lg flex items-center justify-center gap-2"
                style={{ background: "var(--color-primary-gradient)" }}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Manage Allocations</span>
              </Link>
            </div>
          ) : (
            <>
              <Link
                href="/account/savings-plan/allocations"
                className="w-full py-2.5 px-4 rounded-2xl bg-[#141519] hover:bg-white/6 border border-white/10 text-xs font-bold text-white flex items-center justify-center gap-2 transition-colors"
              >
                <Edit3 className="w-3.5 h-3.5 text-[var(--color-primary-light)]" />
                <span>Edit Priorities &amp; Splits</span>
              </Link>

              {allocationResult.rankGroups.map((group) => (
                <div
                  key={group.priorityRank}
                  className="money-card w-full p-4 bg-[#141519] border border-white/8 rounded-3xl space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="px-2.5 py-1 rounded-lg text-xs font-extrabold"
                        style={{
                          backgroundColor: "var(--color-primary-subtle)",
                          color: "var(--color-primary-light)",
                          border: "1px solid var(--color-primary-border)",
                        }}
                      >
                        Rank #{group.priorityRank}
                      </span>
                      <span className="text-xs text-slate-400 font-medium">
                        {group.items.length === 1
                          ? "Solo Priority"
                          : `Shared (${group.percentageSum}%)`}
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-slate-300">
                      {formatMoney(group.totalAllocated, currency)} /{" "}
                      {formatMoney(group.totalTarget, currency)}
                    </span>
                  </div>

                  <div
                    className={`grid grid-cols-1 ${
                      group.items.length > 1 ? "md:grid-cols-2" : ""
                    } gap-3`}
                  >
                    {group.items.map((item) => (
                      <div
                        key={item.id}
                        className="w-full p-4 rounded-2xl bg-white/4 border border-white/8 space-y-3 flex flex-col justify-between min-w-0"
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="text-white font-bold text-sm truncate">
                                  {item.name}
                                </h4>
                                <span className="px-2 py-0.5 rounded-full bg-white/8 text-slate-300 text-[10px] font-bold">
                                  {item.percentage}%
                                </span>
                              </div>
                              <p className="text-xs text-slate-400 mt-1">
                                <span className="text-white font-semibold">
                                  {formatMoney(item.allocatedAmount, currency)}
                                </span>{" "}
                                / {formatMoney(item.targetAmount, currency)}
                              </p>
                            </div>

                            {item.isTargetReached && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold shrink-0">
                                <CheckCircle2 className="w-3 h-3" />
                                Target Reached
                              </span>
                            )}
                          </div>

                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-slate-400">Progress</span>
                              <span className="text-slate-200 font-bold">
                                {item.percentComplete}%
                              </span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-white/8 overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all duration-500"
                                style={{
                                  width: `${item.percentComplete}%`,
                                  background: item.isTargetReached
                                    ? "linear-gradient(90deg, #10b981, #34d399)"
                                    : "var(--color-primary-gradient)",
                                }}
                              />
                            </div>
                          </div>
                        </div>

                        {(item.isTargetReached || item.transferredAmount > 0) && (
                          <div className="pt-1">
                            {item.isFullyTransferred ? (
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400">
                                <WalletIcon className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  Transferred to Wallet (
                                  {formatMoney(item.transferredAmount, currency)} protected)
                                </span>
                              </span>
                            ) : item.isTargetReached ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setTransferTarget({
                                    allocationId: item.id,
                                    targetLabel: item.name,
                                    amount: item.remainingTransferable,
                                  })
                                }
                                className="w-full py-2 px-3 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                              >
                                <ArrowRightLeft className="w-3.5 h-3.5" />
                                <span>Transfer to Wallet</span>
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400/90">
                                <WalletIcon className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {formatMoney(item.transferredAmount, currency)} transferred to
                                  wallet (protected)
                                </span>
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              {allocationResult.unallocatedSurplus > 0 && (
                <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-300 flex items-center justify-between">
                  <span>Unallocated Surplus (goals 100% funded)</span>
                  <strong className="text-emerald-200">
                    {formatMoney(allocationResult.unallocatedSurplus, currency)}
                  </strong>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Transfer to Wallet Modal */}
      {transferTarget && (
        <TransferToWalletModal
          isOpen={Boolean(transferTarget)}
          onClose={() => setTransferTarget(null)}
          wallets={wallets}
          planCurrency={currency}
          targetLabel={transferTarget.targetLabel}
          amount={transferTarget.amount}
          allocationId={transferTarget.allocationId}
          onSuccess={() => {
            toast(`Transferred ${transferTarget.targetLabel} to wallet`, "success");
            fetchPlan();
            onWalletsRefresh?.();
          }}
        />
      )}
    </div>
  );
}
