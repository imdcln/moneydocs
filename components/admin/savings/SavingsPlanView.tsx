"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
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
  AlertCircle,
  Info,
  RefreshCw,
  Edit3,
  Sparkles,
  Scale,
  ShoppingBag,
  History,
  AlertTriangle,
  Plus,
  Minus,
  BookmarkCheck,
  Trash2,
  RotateCcw,
  Undo2,
  ArrowRight,
} from "lucide-react";
import { formatMoney, formatThousands, getCurrencyDisplayCode } from "@/lib/currency";
import { useLanguage } from "@/context/LanguageContext";
import { useToast } from "@/components/ui/Toast";
import { CustomKeypadDrawer, formatKeypadDisplay, safeEvaluateMath } from "@/components/admin/CustomKeypad";
import SavingsPlanSetupWizard from "./SavingsPlanSetupWizard";
import SpendAllocationModal from "./SpendAllocationModal";
import SavingsMiniAiCard from "./SavingsMiniAiCard";
import BudgetOnboardingTour, { type SpotlightStep } from "@/components/admin/budget/BudgetOnboardingTour";
import {
  SAVINGS_TOUR_STEPS,
  SAVINGS_TOUR_STEPS_ID,
  SAVINGS_SETUP_TOUR_STEPS,
  SAVINGS_SETUP_TOUR_STEPS_ID,
  type SavingsTourStep,
  type SavingsSubTab,
} from "./savingsTourSteps";
import type { SavingsPlanApiResponse, WalletOption } from "./SavingsPlanTypes";

interface SavingsPlanViewProps {
  wallets: WalletOption[];
  onWalletsRefresh?: () => void;
  isTourOpen?: boolean;
  onTourClose?: () => void;
  onTourComplete?: () => void;
}

interface SpendModalTarget {
  allocationId?: string;
  claimableId?: string;
  allocationName: string;
  remainingSpendable: number;
  goalTotalTarget?: number;
  alreadySpent?: number;
  isInProgress?: boolean;
}

export default function SavingsPlanView({
  wallets,
  onWalletsRefresh,
  isTourOpen = false,
  onTourClose,
  onTourComplete,
}: SavingsPlanViewProps) {
  const { language, tr } = useLanguage();
  const { toast } = useToast();
  const [data, setData] = useState<SavingsPlanApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<SavingsSubTab>("OVERVIEW");
  const [spendTarget, setSpendTarget] = useState<SpendModalTarget | null>(null);
  const preTourTabRef = useRef<SavingsSubTab>("OVERVIEW");
  const wasTourOpenRef = useRef(false);

  useEffect(() => {
    if (isTourOpen && !wasTourOpenRef.current) {
      preTourTabRef.current = subTab;
    } else if (!isTourOpen && wasTourOpenRef.current) {
      setSubTab(preTourTabRef.current);
    }
    wasTourOpenRef.current = isTourOpen;
  }, [isTourOpen, subTab]);

  const hasActivePlan = Boolean(
    data?.hasPlan &&
      data.plan &&
      data.period &&
      data.evaluation &&
      data.budgetComparison &&
      data.allocationResult
  );

  const tourSteps = useMemo(() => {
    if (!hasActivePlan) {
      return language === "id" ? SAVINGS_SETUP_TOUR_STEPS_ID : SAVINGS_SETUP_TOUR_STEPS;
    }
    return language === "id" ? SAVINGS_TOUR_STEPS_ID : SAVINGS_TOUR_STEPS;
  }, [hasActivePlan, language]);

  const handleTourStepChange = useCallback((_stepIdx: number, step: SpotlightStep) => {
    const savingsStep = step as SavingsTourStep;
    if (savingsStep.tab) {
      setSubTab(savingsStep.tab);
    }
  }, []);
  const [adjustInput, setAdjustInput] = useState("");
  const [adjustKeypadOpen, setAdjustKeypadOpen] = useState(false);
  const [adjustKeypadValue, setAdjustKeypadValue] = useState("");
  const [adjustBusy, setAdjustBusy] = useState(false);
  const [claimBusyId, setClaimBusyId] = useState<string | null>(null);
  const [undoBusyId, setUndoBusyId] = useState<string | null>(null);

  const fetchPlan = useCallback(async () => {
    try {
      setError(null);
      const res = await fetch("/api/finance/savings-plan", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || tr("Failed to load Savings Plan", "Gagal memuat Rencana Tabungan"));
        return;
      }
      setData(json);
      if (json.drawdownNotice) {
        toast(json.drawdownNotice, "info");
      }
    } catch {
      setError(tr("Network error while loading Savings Plan.", "Kesalahan jaringan saat memuat Rencana Tabungan."));
    } finally {
      setLoading(false);
    }
  }, [toast, tr]);

  const openAdjustKeypad = () => {
    setAdjustKeypadValue(adjustInput && adjustInput !== "0" ? adjustInput : "");
    setAdjustKeypadOpen(true);
  };

  const commitAdjustKeypad = () => {
    const evaluated = adjustKeypadValue ? safeEvaluateMath(adjustKeypadValue) : "";
    const num = Number(evaluated);
    setAdjustInput(Number.isFinite(num) && num > 0 ? String(num) : "");
    setAdjustKeypadOpen(false);
  };

  const handleManualAdjustSavings = async (mode: "ADD" | "REMOVE" | "RESET") => {
    if (mode !== "RESET") {
      const val = Number(adjustInput);
      if (!Number.isFinite(val) || val <= 0) {
        toast(tr("Enter a valid positive amount", "Masukkan jumlah positif yang valid"), "info");
        return;
      }
    }
    setAdjustBusy(true);
    try {
      const res = await fetch("/api/finance/savings-plan", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adjustSavingsMode: mode,
          adjustSavingsAmount: mode === "RESET" ? undefined : Number(adjustInput),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || tr("Unable to adjust savings", "Tidak dapat menyesuaikan tabungan"), "info");
        return;
      }
      setData(json);
      setAdjustInput("");
      toast(
        json.gateChangedNotice ||
          (mode === "RESET"
            ? tr("Savings override reset to Auto", "Penyesuaian tabungan direset ke Otomatis")
            : mode === "ADD"
            ? tr("Manual savings boost applied", "Penambahan tabungan manual diterapkan")
            : tr("Manual savings hold-back applied", "Penahanan tabungan manual diterapkan")),
        "success"
      );
    } catch {
      toast(tr("Network error while adjusting savings", "Kesalahan jaringan saat menyesuaikan tabungan"), "info");
    } finally {
      setAdjustBusy(false);
    }
  };

  const handleClaimAllocation = async (allocationId: string) => {
    setClaimBusyId(allocationId);
    try {
      const res = await fetch("/api/finance/savings-plan", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ claimAllocationId: allocationId }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || tr("Unable to lock allocation to Claimables", "Tidak dapat mengunci alokasi ke Klaim"), "info");
        return;
      }
      setData(json);
      toast(tr("Goal locked into Claimables", "Target dikunci ke dalam Klaim"), "success");
    } catch {
      toast(tr("Network error while locking goal", "Kesalahan jaringan saat mengunci target"), "info");
    } finally {
      setClaimBusyId(null);
    }
  };

  const handleReleaseClaimable = async (claimableId: string) => {
    setClaimBusyId(claimableId);
    try {
      const res = await fetch("/api/finance/savings-plan", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ releaseClaimableId: claimableId }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || tr("Unable to release claimable", "Tidak dapat melepaskan klaim"), "info");
        return;
      }
      setData(json);
      toast(tr("Claimable released back to Goals", "Klaim dikembalikan ke Target"), "info");
    } catch {
      toast(tr("Network error while releasing claimable", "Kesalahan jaringan saat melepaskan klaim"), "info");
    } finally {
      setClaimBusyId(null);
    }
  };

  const handleUndoSpend = async (spendRecordId: string, goalName: string) => {
    setUndoBusyId(spendRecordId);
    try {
      const res = await fetch("/api/finance/savings-plan/spend/undo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spendRecordId }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || tr("Unable to undo spend", "Tidak dapat membatalkan pengeluaran"), "info");
        return;
      }
      setData(json);
      toast(
        json.walletRefunded
          ? tr(
              `Undid spend from "${goalName}" — wallet refunded & transaction removed`,
              `Pengeluaran dari "${goalName}" dibatalkan — saldo dompet dikembalikan & transaksi dihapus`
            )
          : tr(`Undid spend from "${goalName}"`, `Pengeluaran dari "${goalName}" dibatalkan`),
        "success"
      );
      onWalletsRefresh?.();
    } catch {
      toast(tr("Network error while undoing spend", "Kesalahan jaringan saat membatalkan pengeluaran"), "info");
    } finally {
      setUndoBusyId(null);
    }
  };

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
          {error || tr("Unable to load Savings Plan.", "Tidak dapat memuat Rencana Tabungan.")}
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
          <span>{tr("Retry", "Coba Lagi")}</span>
        </button>
      </div>
    );
  }

  // First-time user pathway
  if (
    !data.hasPlan ||
    !data.plan ||
    !data.period ||
    !data.evaluation ||
    !data.budgetComparison ||
    !data.allocationResult
  ) {
    return (
      <>
        <div id="spotlight-savings-setup" className="w-full">
          <SavingsPlanSetupWizard
            wallets={wallets}
            defaultCurrency={data.defaultCurrency || "TWD"}
            onCreated={() => {
              toast(tr("Savings Plan created", "Rencana Tabungan dibuat"), "success");
              setLoading(true);
              fetchPlan();
            }}
          />
        </div>
        <BudgetOnboardingTour
          isOpen={isTourOpen}
          onClose={() => onTourClose?.()}
          onComplete={() => onTourComplete?.()}
          steps={tourSteps}
          ariaLabel={tr("Interactive Savings Plan guide tour", "Tur panduan interaktif Rencana Tabungan")}
        />
      </>
    );
  }

  const { plan, period, evaluation, budgetComparison, allocationResult } = data;
  const currency = plan.currency || "TWD";
  const displayCode = getCurrencyDisplayCode(currency);

  const includedCount = plan.includedWalletIds?.length || 0;
  const walletScopeLabel =
    includedCount === 0
      ? tr("All Wallets", "Semua Dompet")
      : tr(
          `${includedCount} Wallet${includedCount === 1 ? "" : "s"}`,
          `${includedCount} Dompet`
        );

  const budgetUsedPercent =
    budgetComparison.startingBudget > 0
      ? Math.min(
          100,
          Math.round((budgetComparison.budgetSpent / budgetComparison.startingBudget) * 100)
        )
      : 0;

  const thresholdUnlockPercent =
    evaluation.effectiveBalanceGate > 0
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round((evaluation.floatingSpendableCash / evaluation.effectiveBalanceGate) * 100)
          )
        )
      : 100;

  const spendRecords = plan.spendRecords || [];
  const manualOffset = evaluation.manualSavingsOffset || 0;
  const hasManualOverride = Math.abs(manualOffset) > 0;
  const activeClaimablesCount = (plan.claimedAllocations || []).filter(
    (c) => c.remainingAmount > 0
  ).length;

  return (
    <div className="w-full space-y-4 animate-fade-in">
      {/* ── Top Hero Summary Card ─────────────────────────────────────────── */}
      <div
        id="spotlight-savings-hero"
        className="money-card w-full p-5 bg-[#141519] border border-white/8 rounded-3xl shadow-xl space-y-4"
      >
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
                    {tr("Target Reached", "Target Tercapai")}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5 flex-wrap">
                <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                <span>{period.label}</span>
                <span>•</span>
                <span>{tr(`${period.daysRemaining}d left`, `Sisa ${period.daysRemaining}h`)}</span>
                <span>•</span>
                <span>{walletScopeLabel}</span>
              </div>
            </div>
          </div>

          <Link
            id="spotlight-savings-edit-btn"
            href="/account/savings-plan/edit"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/6 hover:bg-white/10 border border-white/10 text-slate-200 text-xs font-semibold transition-colors shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{tr("Edit", "Ubah")}</span>
          </Link>
        </div>

        {/* Saved vs Goal + Safety Floor */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-3.5 rounded-2xl bg-white/4 border border-white/6 min-w-0">
            <p className="text-[11px] text-slate-400 font-medium">{tr("Saved / Goal", "Tersimpan / Target")}</p>
            <p className="text-lg font-extrabold text-white mt-0.5 truncate">
              {formatMoney(evaluation.planSavedAmount, currency)}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5 truncate">
              {tr("of", "dari")} {formatMoney(evaluation.targetAmount, currency)}
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/4 border border-white/6 min-w-0">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] text-slate-400 font-medium">{tr("Safety Floor", "Batas Aman")}</span>
              {evaluation.isTriggered ? (
                <Unlock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              )}
            </div>
            <p className="text-lg font-extrabold text-white mt-0.5 truncate">
              {formatMoney(evaluation.effectiveBalanceGate, currency)}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5 truncate">
              {evaluation.floorDipAmount > 0 ? (
                <span className="text-amber-300 font-semibold">
                  {tr(
                    `Dipping ${formatMoney(evaluation.floorDipAmount, currency)} below floor`,
                    `Turun ${formatMoney(evaluation.floorDipAmount, currency)} di bawah batas`
                  )}
                </span>
              ) : evaluation.isTriggered ? (
                tr("Unlocked", "Terbuka")
              ) : (
                tr(
                  `Need ${formatMoney(evaluation.amountToTrigger, currency)} more`,
                  `Butuh ${formatMoney(evaluation.amountToTrigger, currency)} lagi`
                )
              )}
            </p>
          </div>
        </div>

        {/* Main Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400 font-medium">{tr("Goal Progress", "Progres Target")}</span>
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

        {/* Warning Banner when Manual Boost Dips Below Normal Safety Floor */}
        {evaluation.floorDipAmount > 0 && (
          <div className="p-3.5 rounded-2xl bg-amber-500/12 border border-amber-500/35 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-100 leading-relaxed min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5 min-w-0">
                <p className="font-bold text-amber-300">
                  {tr("Using Money Below Your Normal Safety Floor", "Menggunakan Dana di Bawah Batas Aman Normal")}
                </p>
                <p className="text-[11px] text-amber-100/90">
                  {language === "id" ? (
                    <>
                      Sisa cadangan Anda ({formatMoney(evaluation.bufferRemaining, currency)}) berada{" "}
                      <strong className="text-amber-300">
                        {formatMoney(evaluation.floorDipAmount, currency)}
                      </strong>{" "}
                      di bawah batas aman normal Anda ({formatMoney(evaluation.effectiveBalanceGate, currency)}
                      ). Batas aman Anda sendiri tidak diubah.
                    </>
                  ) : (
                    <>
                      Your remaining buffer ({formatMoney(evaluation.bufferRemaining, currency)}) is{" "}
                      <strong className="text-amber-300">
                        {formatMoney(evaluation.floorDipAmount, currency)}
                      </strong>{" "}
                      below your normal floor ({formatMoney(evaluation.effectiveBalanceGate, currency)}
                      ). Your safety floor itself was not changed.
                    </>
                  )}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={adjustBusy}
              onClick={() => handleManualAdjustSavings("RESET")}
              className="px-2.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 text-[10px] font-bold shrink-0 cursor-pointer transition-colors disabled:opacity-40"
            >
              {tr("Reset", "Reset")}
            </button>
          </div>
        )}

        {/* Warning Banner when Scoped Balance drops below Threshold + Claimed Savings */}
        {evaluation.isBelowExpectedMoney && (
          <div className="p-3.5 rounded-2xl bg-rose-500/12 border border-rose-500/35 flex items-start gap-2.5 text-xs text-rose-100 leading-relaxed">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-1 min-w-0">
              <p className="font-bold text-rose-300">
                {tr("Balance Below Expected Protected Money", "Saldo di Bawah Dana Terlindungi yang Diharapkan")}
              </p>
              <p className="text-[11px] text-rose-100/90">
                {language === "id" ? (
                  <>
                    Saldo dompet terpilih saat ini (
                    <strong>{formatMoney(evaluation.totalScopedBalance, currency)}</strong>) berada{" "}
                    <strong className="text-rose-300">
                      {formatMoney(evaluation.expectedMoneyShortfall, currency)}
                    </strong>{" "}
                    di bawah Batas Aman + Klaim (
                    <strong>{formatMoney(evaluation.expectedExistingMoney, currency)}</strong>). Target
                    yang diklaim tetap aman di Klaim, atau Anda dapat melepaskannya untuk menyeimbangkan ulang.
                  </>
                ) : (
                  <>
                    Your current scoped balance (
                    <strong>{formatMoney(evaluation.totalScopedBalance, currency)}</strong>) is{" "}
                    <strong className="text-rose-300">
                      {formatMoney(evaluation.expectedMoneyShortfall, currency)}
                    </strong>{" "}
                    below your Safety Floor + Claimables (
                    <strong>{formatMoney(evaluation.expectedExistingMoney, currency)}</strong>). Your
                    claimed goals remain safely in Claimables, or you can release them to rebalance.
                  </>
                )}
              </p>
            </div>
          </div>
        )}

        {/* Status Helper Banner */}
        {evaluation.status === "NO_SURPLUS" && (
          <div className="p-3.5 rounded-2xl bg-slate-800/70 border border-white/10 flex items-start gap-2.5 text-xs text-slate-300 leading-relaxed">
            <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <p>
              {language === "id" ? (
                <>
                  Saldo dompet terpilih Anda adalah <strong className="text-white">0 {displayCode}</strong>.
                  Tabungan mulai dihitung setelah saldo Anda melewati{" "}
                  <strong className="text-white">
                    {formatMoney(evaluation.effectiveBalanceGate, currency)}
                  </strong>
                  .
                </>
              ) : (
                <>
                  Your scoped wallet balance is <strong className="text-white">0 {displayCode}</strong>.
                  Savings start counting once your balance passes{" "}
                  <strong className="text-white">
                    {formatMoney(evaluation.effectiveBalanceGate, currency)}
                  </strong>
                  .
                </>
              )}
            </p>
          </div>
        )}

        {evaluation.status === "BELOW_THRESHOLD" && !evaluation.isBelowExpectedMoney && (
          <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 space-y-2">
            <div className="flex items-start justify-between gap-2 text-xs">
              <div className="flex items-start gap-2.5 text-amber-100/90 leading-relaxed min-w-0">
                <Lock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <p>
                  {manualOffset < 0 ? (
                    language === "id" ? (
                      <>
                        Tabungan saat ini ditahan oleh penyesuaian manual Anda (
                        <strong>{formatMoney(manualOffset, currency)}</strong>). Reset ke Otomatis di bawah
                        untuk memulihkan perhitungan normal.
                      </>
                    ) : (
                      <>
                        Savings are currently held back by your manual adjustment (
                        <strong>{formatMoney(manualOffset, currency)}</strong>). Reset to Auto below
                        to restore normal calculation.
                      </>
                    )
                  ) : language === "id" ? (
                    <>
                      Saldo belum terklaim ({formatMoney(evaluation.floatingSpendableCash, currency)})
                      belum melewati batas aman{" "}
                      <strong>{formatMoney(evaluation.effectiveBalanceGate, currency)}</strong>. Butuh{" "}
                      <strong>{formatMoney(evaluation.amountToTrigger, currency)}</strong> lagi — atau
                      gunakan Penyesuaian Manual di Ringkasan.
                    </>
                  ) : (
                    <>
                      Unclaimed balance ({formatMoney(evaluation.floatingSpendableCash, currency)})
                      hasn&apos;t passed your{" "}
                      <strong>{formatMoney(evaluation.effectiveBalanceGate, currency)}</strong>{" "}
                      safety floor yet.{" "}
                      <strong>{formatMoney(evaluation.amountToTrigger, currency)}</strong> more
                      needed — or use Manual Override in Overview.
                    </>
                  )}
                </p>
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
      </div>

      {/* ── Segmented Control: Overview | Goals | Claim | History ── */}
      <div
        id="spotlight-savings-tabs"
        className="grid grid-cols-4 w-full p-1 rounded-2xl bg-[#141519] border border-white/8 gap-1"
      >
        {(
          [
            { key: "OVERVIEW", label: tr("Overview", "Ringkasan") },
            { key: "ALLOCATIONS", label: `${tr("Goals", "Target")} (${allocationResult.allocations.length})` },
            { key: "CLAIMABLES", label: `${tr("Claim", "Klaim")} (${activeClaimablesCount})` },
            { key: "HISTORY", label: `${tr("History", "Riwayat")} (${(plan.periodHistory || []).length})` },
          ] as const
        ).map((tab) => {
          const active = subTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSubTab(tab.key)}
              className={`w-full py-2 px-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center justify-center truncate ${
                active ? "text-white shadow-sm" : "text-slate-400 hover:text-white"
              }`}
              style={
                active
                  ? {
                      backgroundColor: "var(--color-primary-subtle)",
                      color: "var(--color-primary-light)",
                      border: "1px solid var(--color-primary-border)",
                    }
                  : undefined
              }
            >
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ── Sub-Tab Content ──────────────────────────────────────────────── */}
      {subTab === "OVERVIEW" ? (
        <div className="w-full space-y-4">
          {/* Mini AI Coach */}
          <div id="spotlight-savings-coach" className="w-full">
            <SavingsMiniAiCard
              plan={plan}
              period={period}
              evaluation={evaluation}
              budgetComparison={budgetComparison}
            />
          </div>

          {/* Cumulative Cashflow Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="money-card p-4 bg-[#141519] border border-white/8 rounded-2xl min-w-0">
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                <span>{tr("Cumulative Income", "Total Pemasukan")}</span>
                <TrendingUp className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              </div>
              <p className="text-base font-extrabold text-emerald-400 truncate">
                {formatMoney(evaluation.cumulativeIncome, currency)}
              </p>
            </div>

            <div className="money-card p-4 bg-[#141519] border border-white/8 rounded-2xl min-w-0">
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                <span>{tr("Cumulative Expenses", "Total Pengeluaran")}</span>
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
                <p className="text-xs font-semibold text-white">{tr("Net Surplus", "Surplus Bersih")}</p>
                <p className="text-[11px] text-slate-400">{tr("Income minus expenses", "Pemasukan dikurangi pengeluaran")}</p>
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
                  {tr("Starting vs. Ongoing Budget", "Anggaran Awal vs. Berjalan")}
                </h3>
                <p className="text-[11px] text-slate-400">
                  {tr(
                    `Remaining ${budgetComparison.daysRemaining}d in active period`,
                    `Sisa ${budgetComparison.daysRemaining} hari di periode aktif`
                  )}
                </p>
              </div>
              <Link
                href="/budgets"
                className="text-xs font-semibold hover:underline shrink-0"
                style={{ color: "var(--color-primary-light)" }}
              >
                {tr("Budgets →", "Anggaran →")}
              </Link>
            </div>

            {!budgetComparison.hasBudgets ? (
              <div className="p-4 rounded-2xl bg-white/4 border border-white/6 text-xs text-slate-400 flex items-center justify-between gap-3">
                <span>{tr("No active budgets found for this period.", "Tidak ada anggaran aktif untuk periode ini.")}</span>
                <Link
                  href="/budgets"
                  className="px-3 py-1.5 rounded-xl bg-white/8 hover:bg-white/12 text-white font-semibold shrink-0"
                >
                  {tr("Set Budget", "Atur Anggaran")}
                </Link>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-2xl bg-white/4 border border-white/6 min-w-0">
                    <p className="text-[11px] text-slate-400 font-medium">{tr("Starting Budget", "Anggaran Awal")}</p>
                    <p className="text-base font-extrabold text-white mt-0.5 truncate">
                      {formatMoney(budgetComparison.startingBudget, currency)}
                    </p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      {tr(
                        `${budgetComparison.budgetCount} budget${budgetComparison.budgetCount === 1 ? "" : "s"}`,
                        `${budgetComparison.budgetCount} anggaran`
                      )}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-white/4 border border-white/6 min-w-0">
                    <p className="text-[11px] text-slate-400 font-medium">{tr("Ongoing Remaining", "Sisa Berjalan")}</p>
                    <p className="text-base font-extrabold text-emerald-400 mt-0.5 truncate">
                      {formatMoney(budgetComparison.ongoingRemainingBudget, currency)}
                    </p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      {tr(`${budgetUsedPercent}% spent`, `${budgetUsedPercent}% terpakai`)}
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

          {/* Savings Override (Non-Destructive — Never Changes Normal Safety Floor) */}
          <div
            id="spotlight-savings-override"
            className="money-card w-full p-5 bg-[#141519] border border-white/8 rounded-3xl space-y-3.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-white font-bold text-sm">{tr("Manual Savings Override", "Penyesuaian Tabungan Manual")}</h3>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                  {tr(
                    "Temporarily count more (or hold back) savings without altering your normal safety floor.",
                    "Hitung lebih banyak (atau tahan) tabungan sementara tanpa mengubah batas aman normal Anda."
                  )}
                </p>
              </div>
              {hasManualOverride && (
                <button
                  type="button"
                  disabled={adjustBusy}
                  onClick={() => handleManualAdjustSavings("RESET")}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/8 hover:bg-white/14 text-slate-200 text-[11px] font-bold shrink-0 cursor-pointer transition-colors disabled:opacity-40"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{tr("Reset", "Reset")}</span>
                </button>
              )}
            </div>

            {/* Clean Breakdown */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-white/4 border border-white/6 min-w-0">
                <p className="text-[10px] text-slate-400">{tr("Safety Floor", "Batas Aman")}</p>
                <p className="text-xs font-bold text-white mt-0.5 truncate">
                  {formatMoney(evaluation.effectiveBalanceGate, currency)}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-white/4 border border-white/6 min-w-0">
                <p className="text-[10px] text-slate-400">{tr("Override", "Penyesuaian")}</p>
                <p
                  className={`text-xs font-bold mt-0.5 truncate ${
                    manualOffset > 0
                      ? "text-amber-300"
                      : manualOffset < 0
                      ? "text-sky-300"
                      : "text-slate-300"
                  }`}
                >
                  {manualOffset === 0
                    ? tr("Auto (0)", "Otomatis (0)")
                    : `${manualOffset > 0 ? "+" : ""}${formatMoney(manualOffset, currency)}`}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-white/4 border border-white/6 min-w-0">
                <p className="text-[10px] text-slate-400">{tr("Buffer Left", "Sisa Cadangan")}</p>
                <p
                  className={`text-xs font-bold mt-0.5 truncate ${
                    evaluation.floorDipAmount > 0 ? "text-amber-300" : "text-emerald-400"
                  }`}
                >
                  {formatMoney(evaluation.bufferRemaining, currency)}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <button
                type="button"
                onClick={openAdjustKeypad}
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/8 border border-white/10 hover:border-emerald-400/60 text-xs text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
              >
                {Number(adjustInput) > 0 ? (
                  <>
                    <span className="text-white font-bold tabular-nums">
                      {formatThousands(Number(adjustInput))}
                    </span>
                    <span className="text-[11px] text-slate-400 font-semibold">{displayCode}</span>
                  </>
                ) : (
                  <span className="text-slate-400">{tr(`Enter amount (${displayCode})`, `Masukkan jumlah (${displayCode})`)}</span>
                )}
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={adjustBusy}
                  onClick={() => handleManualAdjustSavings("ADD")}
                  className="flex-1 sm:flex-none px-3.5 py-2.5 rounded-xl bg-emerald-600/85 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{tr("Boost", "Tambah")}</span>
                </button>
                <button
                  type="button"
                  disabled={adjustBusy || evaluation.availableSavings <= 0}
                  onClick={() => handleManualAdjustSavings("REMOVE")}
                  className="flex-1 sm:flex-none px-3.5 py-2.5 rounded-xl bg-white/8 hover:bg-white/12 text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40"
                >
                  <Minus className="w-3.5 h-3.5" />
                  <span>{tr("Hold Back", "Tahan")}</span>
                </button>
              </div>
            </div>
          </div>

          <div id="spotlight-savings-activity" className="w-full space-y-4">
            {/* Recent Goal Spends (With Targeted Undo!) */}
            {spendRecords.length > 0 && (
              <div className="money-card w-full p-5 bg-[#141519] border border-white/8 rounded-3xl space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <ShoppingBag className="w-4 h-4 text-sky-400 shrink-0" />
                    <h3 className="text-white font-bold text-sm truncate">
                      {tr("Recent Goal Spends", "Pengeluaran Target Terbaru")}
                    </h3>
                  </div>
                  <span className="text-[10px] text-slate-400 shrink-0">
                    {tr("Undo refunds & deletes tx", "Batal mengembalikan & hapus tx")}
                  </span>
                </div>
                <div className="max-h-60 overflow-y-auto overscroll-contain pr-1.5 divide-y divide-white/5">
                  {spendRecords.map((rec) => {
                    const isUndone = Boolean(rec.revertedAt);
                    return (
                      <div
                        key={rec._id}
                        className="py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p
                              className={`text-xs font-semibold truncate ${
                                isUndone ? "text-slate-500 line-through" : "text-white"
                              }`}
                            >
                              {rec.allocationName}
                            </p>
                            {isUndone && (
                              <span className="px-1.5 py-0.5 rounded bg-white/8 text-[10px] text-slate-400 font-semibold">
                                {tr("Undone", "Dibatalkan")}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 truncate">
                            {rec.walletName} • {new Date(rec.spentAt).toLocaleDateString()}
                            {rec.note ? ` • ${rec.note}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`text-xs font-bold tabular-nums ${
                              isUndone ? "text-slate-500 line-through" : "text-sky-300"
                            }`}
                          >
                            -{formatMoney(rec.amount, currency)}
                          </span>
                          {!isUndone && (
                            <button
                              type="button"
                              disabled={undoBusyId === rec._id}
                              onClick={() => handleUndoSpend(rec._id, rec.allocationName)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/8 hover:bg-rose-500/20 border border-white/10 hover:border-rose-500/35 text-slate-200 hover:text-rose-200 text-[10px] font-bold transition-colors cursor-pointer disabled:opacity-40"
                              title={tr("Undo spend, refund wallet & remove transaction", "Batalkan pengeluaran, kembalikan saldo & hapus transaksi")}
                            >
                              <Undo2 className="w-3 h-3" />
                              <span>{undoBusyId === rec._id ? "..." : tr("Undo", "Batal")}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Savings Activity & Audit Log (Read-Only, Scrollable) */}
            <div className="money-card w-full p-5 bg-[#141519] border border-white/8 rounded-3xl space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <History className="w-4 h-4 text-sky-400 shrink-0" />
                  <h3 className="text-white font-bold text-sm truncate">
                    {tr("Activity & Ledger Log", "Log Aktivitas & Buku Besar")}
                  </h3>
                </div>
                <span className="text-[10px] text-slate-400 bg-white/5 border border-white/8 px-2 py-0.5 rounded-full shrink-0 tabular-nums">
                  {plan.activityLogs && plan.activityLogs.length > 0
                    ? `${plan.activityLogs.length} ${tr(
                        plan.activityLogs.length === 1 ? "entry" : "entries",
                        "entri"
                      )}`
                    : tr("Audit trail", "Jejak audit")}
                </span>
              </div>
              {!plan.activityLogs || plan.activityLogs.length === 0 ? (
                <p className="text-[11px] text-slate-400 py-3 text-center">
                  {tr(
                    "No activity recorded yet. Changes to goals, overrides, and safety floor alerts will appear here.",
                    "Belum ada aktivitas tercatat. Perubahan target, penyesuaian manual, dan peringatan batas aman akan muncul di sini."
                  )}
                </p>
              ) : (
                <div className="max-h-72 overflow-y-auto overscroll-contain pr-1.5 divide-y divide-white/5">
                  {plan.activityLogs.map((log) => (
                    <div key={log._id} className="py-2.5 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-white">{log.title}</p>
                        <span className="text-[10px] text-slate-500 shrink-0">
                          {new Date(log.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">{log.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : subTab === "ALLOCATIONS" ? (
        /* ── Goals Sub-Tab ───────────────────────────────────────────────── */
        <div id="spotlight-savings-goals-panel" className="w-full space-y-4">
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
              <h3 className="text-white font-bold text-base">{tr("No Goals Yet", "Belum Ada Target")}</h3>
              <p className="text-xs text-slate-400">
                {tr(
                  "Split your savings across prioritized goals with shared-rank percentage splits and overflow cascading.",
                  "Bagi tabungan Anda ke berbagai target prioritas dengan pembagian persentase dan pelimpahan otomatis."
                )}
              </p>
              <Link
                href="/account/savings-plan/allocations"
                className="w-full py-2.5 px-4 rounded-xl text-white text-xs font-bold shadow-lg flex items-center justify-center gap-2"
                style={{ background: "var(--color-primary-gradient)" }}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{tr("Manage Goals", "Kelola Target")}</span>
              </Link>
            </div>
          ) : (
            <>
              <Link
                href="/account/savings-plan/allocations"
                className="w-full py-2.5 px-4 rounded-2xl bg-[#141519] hover:bg-white/6 border border-white/10 text-xs font-bold text-white flex items-center justify-center gap-2 transition-colors"
              >
                <Edit3 className="w-3.5 h-3.5 text-[var(--color-primary-light)]" />
                <span>{tr("Edit Priorities & Splits", "Ubah Prioritas & Pembagian")}</span>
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
                        {tr(`Rank #${group.priorityRank}`, `Peringkat #${group.priorityRank}`)}
                      </span>
                      <span className="text-xs text-slate-400 font-medium">
                        {group.items.length === 1
                          ? tr("Solo Priority", "Prioritas Tunggal")
                          : tr(`Shared (${group.percentageSum}%)`, `Berbagi (${group.percentageSum}%)`)}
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
                    {group.items.map((item) => {
                      const alreadyClaimed = (plan.claimedAllocations || []).some(
                        (c) => c.allocationId === item.id && c.remainingAmount > 0
                      );
                      const spentPct =
                        item.targetAmount > 0
                          ? Math.min(100, (item.spentAmount / item.targetAmount) * 100)
                          : 0;
                      const savedPct =
                        item.targetAmount > 0
                          ? Math.min(
                              Math.max(0, 100 - spentPct),
                              (item.allocatedAmount / item.targetAmount) * 100
                            )
                          : 0;
                      const remainingToFinish = Math.max(
                        0,
                        item.effectiveTargetAmount - item.allocatedAmount
                      );

                      return (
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
                                  {tr("saved", "tersimpan")}
                                  {item.spentAmount > 0 ? (
                                    <span className="text-sky-300">
                                      {" "}
                                      + {formatMoney(item.spentAmount, currency)} {tr("spent", "terpakai")}
                                    </span>
                                  ) : null}{" "}
                                  / {formatMoney(item.targetAmount, currency)}
                                </p>
                              </div>

                              {item.isTargetReached && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold shrink-0">
                                  <CheckCircle2 className="w-3 h-3" />
                                  {tr("Reached", "Tercapai")}
                                </span>
                              )}
                            </div>

                            {/* Dual-Segment Progress Bar: Spent (sky) + Saved (theme/emerald) */}
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="text-slate-400">
                                  {item.isTargetReached
                                    ? tr("Completed", "Selesai")
                                    : tr(
                                        `${formatMoney(remainingToFinish, currency)} left`,
                                        `Sisa ${formatMoney(remainingToFinish, currency)}`
                                      )}
                                </span>
                                <span className="text-slate-200 font-bold">
                                  {item.percentComplete}%
                                </span>
                              </div>
                              <div className="h-2.5 w-full rounded-full bg-white/8 overflow-hidden flex">
                                {spentPct > 0 && (
                                  <div
                                    className="h-full transition-all duration-500 shrink-0"
                                    style={{
                                      width: `${spentPct}%`,
                                      background: "linear-gradient(90deg, #0ea5e9, #38bdf8)",
                                    }}
                                    title={`${tr("Spent", "Terpakai")}: ${formatMoney(item.spentAmount, currency)}`}
                                  />
                                )}
                                {savedPct > 0 && (
                                  <div
                                    className="h-full transition-all duration-500 shrink-0"
                                    style={{
                                      width: `${savedPct}%`,
                                      background: item.isTargetReached
                                        ? "linear-gradient(90deg, #10b981, #34d399)"
                                        : "var(--color-primary-gradient)",
                                    }}
                                    title={`${tr("Saved", "Tersimpan")}: ${formatMoney(item.allocatedAmount, currency)}`}
                                  />
                                )}
                              </div>
                              {item.spentAmount > 0 && (
                                <div className="flex items-center gap-3 text-[10px] text-slate-400 pt-0.5 flex-wrap">
                                  <span className="inline-flex items-center gap-1">
                                    <span className="w-2 h-2 rounded-full bg-sky-400 inline-block" />
                                    {tr("Spent", "Terpakai")}: {formatMoney(item.spentAmount, currency)}
                                  </span>
                                  <span className="inline-flex items-center gap-1">
                                    <span
                                      className="w-2 h-2 rounded-full inline-block"
                                      style={{
                                        background: item.isTargetReached
                                          ? "#10b981"
                                          : "var(--color-primary)",
                                      }}
                                    />
                                    {tr("Saved", "Tersimpan")}: {formatMoney(item.allocatedAmount, currency)}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Goal Actions */}
                          {(alreadyClaimed || item.isTargetReached || item.remainingSpendable > 0) && (
                            <div className="pt-1 space-y-2">
                              {alreadyClaimed ? (
                                <button
                                  type="button"
                                  onClick={() => setSubTab("CLAIMABLES")}
                                  className="w-full py-2 px-3 rounded-xl bg-amber-500/12 hover:bg-amber-500/20 border border-amber-500/30 text-amber-200 text-xs font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer"
                                >
                                  <span className="inline-flex items-center gap-1.5">
                                    <BookmarkCheck className="w-3.5 h-3.5 shrink-0" />
                                    <span>{tr("Locked in Claimables", "Terkunci di Klaim")}</span>
                                  </span>
                                  <span className="inline-flex items-center gap-1 text-[10px] text-amber-300">
                                    <span>{tr("Manage", "Kelola")}</span>
                                    <ArrowRight className="w-3 h-3" />
                                  </span>
                                </button>
                              ) : (
                                <>
                                  {item.isTargetReached && (
                                    <button
                                      type="button"
                                      disabled={claimBusyId === item.id}
                                      onClick={() => handleClaimAllocation(item.id)}
                                      className="w-full py-2 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                                    >
                                      <Lock className="w-3.5 h-3.5" />
                                      <span>
                                        {claimBusyId === item.id
                                          ? tr("Locking...", "Mengunci...")
                                          : tr("Lock to Claimables", "Kunci ke Klaim")}
                                      </span>
                                    </button>
                                  )}

                                  {item.remainingSpendable > 0 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSpendTarget({
                                          allocationId: item.id,
                                          allocationName: item.name,
                                          remainingSpendable: item.remainingSpendable,
                                          goalTotalTarget: item.targetAmount,
                                          alreadySpent: item.spentAmount,
                                          isInProgress: !item.isTargetReached,
                                        })
                                      }
                                      className="w-full py-2 px-3 rounded-xl bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/30 text-sky-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                    >
                                      <ShoppingBag className="w-3.5 h-3.5" />
                                      <span>
                                        {tr(
                                          `Spend From Goal (${formatMoney(item.remainingSpendable, currency)} available)`,
                                          `Gunakan Dana Target (${formatMoney(item.remainingSpendable, currency)} tersedia)`
                                        )}
                                      </span>
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}

              {allocationResult.unallocatedSurplus > 0 && (
                <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-300 flex items-center justify-between">
                  <span>{tr("Unallocated Surplus (goals 100% funded)", "Surplus Belum Dialokasikan (target 100% terpenuhi)")}</span>
                  <strong className="text-emerald-200">
                    {formatMoney(allocationResult.unallocatedSurplus, currency)}
                  </strong>
                </div>
              )}
            </>
          )}
        </div>
      ) : subTab === "CLAIMABLES" ? (
        /* ── Claimables Sub-Tab ──────────────────────────────────────────── */
        <div id="spotlight-savings-claim-panel" className="w-full space-y-4">
          {!plan.claimedAllocations || plan.claimedAllocations.length === 0 ? (
            <div className="money-card w-full p-7 bg-[#141519] border border-white/8 rounded-3xl text-center space-y-2.5">
              <BookmarkCheck className="w-8 h-8 text-slate-400 mx-auto" />
              <h3 className="text-white font-bold text-sm">{tr("No Claimable Goals Yet", "Belum Ada Target yang Dapat Diklaim")}</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                {tr(
                  "When a goal reaches 100%, lock it into Claimables so it stays earmarked and protected here until you redeem it.",
                  "Saat target mencapai 100%, kunci ke dalam Klaim agar dananya tetap terlindungi di sini hingga Anda menggunakannya."
                )}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {plan.claimedAllocations.map((c) => {
                const isSpent = c.remainingAmount <= 0;
                const spentPct = c.amount > 0 ? Math.min(100, (c.spentAmount / c.amount) * 100) : 0;
                const remainPct = Math.max(0, 100 - spentPct);
                return (
                  <div
                    key={c._id}
                    className="money-card w-full p-4 bg-[#141519] border border-white/8 rounded-3xl space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="text-white font-bold text-sm truncate">{c.name}</h4>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {tr("Locked", "Dikunci")} {new Date(c.claimedAt).toLocaleDateString()}
                          {c.periodLabel ? ` • ${c.periodLabel}` : ""}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          isSpent
                            ? "bg-slate-700/60 text-slate-300"
                            : "bg-emerald-500/15 border border-emerald-500/30 text-emerald-300"
                        }`}
                      >
                        {isSpent ? tr("Redeemed", "Digunakan") : tr("Protected", "Terlindungi")}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-baseline justify-between text-xs">
                        <span className="text-slate-400">{tr("Remaining Protected", "Sisa Terlindungi")}</span>
                        <span className="text-base font-extrabold text-white">
                          {formatMoney(c.remainingAmount, currency)}{" "}
                          <span className="text-[11px] font-normal text-slate-400">
                            / {formatMoney(c.amount, currency)}
                          </span>
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-white/8 overflow-hidden flex">
                        {spentPct > 0 && (
                          <div
                            className="h-full shrink-0"
                            style={{
                              width: `${spentPct}%`,
                              background: "linear-gradient(90deg, #0ea5e9, #38bdf8)",
                            }}
                          />
                        )}
                        {remainPct > 0 && (
                          <div
                            className="h-full shrink-0"
                            style={{
                              width: `${remainPct}%`,
                              background: "linear-gradient(90deg, #10b981, #34d399)",
                            }}
                          />
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      {!isSpent && (
                        <button
                          type="button"
                          onClick={() =>
                            setSpendTarget({
                              claimableId: c._id,
                              allocationId: c.allocationId,
                              allocationName: c.name,
                              remainingSpendable: c.remainingAmount,
                              goalTotalTarget: c.amount,
                              alreadySpent: c.spentAmount,
                              isInProgress: false,
                            })
                          }
                          className="flex-1 py-2 px-3 rounded-xl bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/30 text-sky-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
                          <span>{tr("Redeem / Spend", "Tukar / Gunakan")}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={claimBusyId === c._id}
                        onClick={() => handleReleaseClaimable(c._id)}
                        className="py-2 px-3 rounded-xl bg-white/6 hover:bg-white/12 text-slate-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                        title={tr("Release from Claimables", "Lepaskan dari Klaim")}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{tr("Release", "Lepaskan")}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* ── Period History Sub-Tab ──────────────────────────────────────── */
        <div id="spotlight-savings-history-panel" className="w-full space-y-4">
          {!plan.periodHistory || plan.periodHistory.length === 0 ? (
            <div className="money-card w-full p-7 bg-[#141519] border border-white/8 rounded-3xl text-center space-y-2.5">
              <History className="w-8 h-8 text-slate-400 mx-auto" />
              <h3 className="text-white font-bold text-sm">{tr("No Past Period Recaps Yet", "Belum Ada Rekap Periode Lalu")}</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                {tr(
                  "When your active savings period ends, a complete recap of that period is automatically saved here.",
                  "Saat periode tabungan aktif Anda berakhir, rekap lengkap periode tersebut otomatis disimpan di sini."
                )}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {plan.periodHistory.map((h) => (
                <div
                  key={h._id}
                  className="money-card w-full p-4 bg-[#141519] border border-white/8 rounded-3xl space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-white font-bold text-sm truncate">{h.periodLabel}</h4>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {new Date(h.startDate).toLocaleDateString()} –{" "}
                        {new Date(h.endDate).toLocaleDateString()}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        h.isTargetReached
                          ? "bg-emerald-500/15 border border-emerald-500/30 text-emerald-300"
                          : "bg-white/8 text-slate-300"
                      }`}
                    >
                      {h.isTargetReached ? tr("Goal Reached", "Target Tercapai") : tr("Archived", "Diarsipkan")}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="p-2.5 rounded-xl bg-white/4 border border-white/6">
                      <p className="text-[10px] text-slate-400">{tr("Saved / Target", "Tersimpan / Target")}</p>
                      <p className="font-bold text-white mt-0.5 truncate">
                        {formatMoney(h.savedAmount, h.currency)} /{" "}
                        {formatMoney(h.targetAmount, h.currency)}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white/4 border border-white/6">
                      <p className="text-[10px] text-slate-400">{tr("Ending Balance", "Saldo Akhir")}</p>
                      <p className="font-bold text-slate-200 mt-0.5 truncate">
                        {formatMoney(h.totalScopedBalance, h.currency)}
                      </p>
                    </div>
                  </div>

                  {h.allocationsSnapshot && h.allocationsSnapshot.length > 0 && (
                    <div className="pt-1 border-t border-white/6 space-y-1.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {tr("Goals Recap", "Rekap Target")}
                      </p>
                      {h.allocationsSnapshot.map((a, idx) => (
                        <div
                          key={`${h._id}_${idx}`}
                          className="flex items-center justify-between text-[11px]"
                        >
                          <span className="text-slate-300 truncate">
                            {a.name} {a.claimed ? `• ${tr("Claimed", "Diklaim")}` : ""}
                          </span>
                          <span className="text-white font-semibold shrink-0">
                            {formatMoney(a.allocatedAmount, h.currency)} /{" "}
                            {formatMoney(a.targetAmount, h.currency)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Unified Spend / Redeem Modal (Used by BOTH Goals Tab and Claim Tab) */}
      {spendTarget && (
        <SpendAllocationModal
          isOpen={Boolean(spendTarget)}
          onClose={() => setSpendTarget(null)}
          wallets={wallets}
          includedWalletIds={plan.includedWalletIds}
          planCurrency={currency}
          allocationId={spendTarget.allocationId}
          claimableId={spendTarget.claimableId}
          allocationName={spendTarget.allocationName}
          remainingSpendable={spendTarget.remainingSpendable}
          goalTotalTarget={spendTarget.goalTotalTarget}
          alreadySpent={spendTarget.alreadySpent}
          isInProgress={spendTarget.isInProgress}
          onSuccess={(savingsNotice) => {
            toast(
              tr(
                `Recorded spending from ${spendTarget.allocationName}`,
                `Pengeluaran dari ${spendTarget.allocationName} dicatat`
              ),
              "success"
            );
            if (savingsNotice) toast(savingsNotice, "info");
            fetchPlan();
            onWalletsRefresh?.();
          }}
        />
      )}

      {/* Custom Keypad Drawer for Manual Savings Override */}
      <CustomKeypadDrawer
        isOpen={adjustKeypadOpen}
        onClose={() => setAdjustKeypadOpen(false)}
        title={tr("Manual Savings Override", "Penyesuaian Tabungan Manual")}
        currencyCode={displayCode}
        displayValue={formatKeypadDisplay(adjustKeypadValue)}
        value={adjustKeypadValue}
        onChange={setAdjustKeypadValue}
        onSubmit={commitAdjustKeypad}
        quickOptions="amounts"
        clearValue=""
        overlayClassName="bg-black/50"
        panelClassName="pb-6"
        footer={
          <div className="px-2 pt-3 pb-2 border-t border-white/8 mt-2">
            <button
              type="button"
              onClick={commitAdjustKeypad}
              className="w-full py-3.5 rounded-full bg-[#26282f] hover:bg-[#32353e] active:bg-[#1f2026] text-white font-bold text-sm tracking-wide transition-all shadow-md text-center cursor-pointer"
            >
              {tr("Done", "Selesai")}
            </button>
          </div>
        }
      />

      {/* Interactive Tour & Guide Overlay (Portaled to document.body) */}
      <BudgetOnboardingTour
        isOpen={isTourOpen}
        onClose={() => onTourClose?.()}
        onComplete={() => onTourComplete?.()}
        onStepChange={handleTourStepChange}
        steps={tourSteps}
        ariaLabel={tr("Interactive Savings Plan guide tour", "Tur panduan interaktif Rencana Tabungan")}
      />
    </div>
  );
}
