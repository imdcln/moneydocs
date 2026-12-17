"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ShieldAlert,
  Calendar,
  Target,
  Wallet as WalletIcon,
  CheckCircle2,
  Save,
} from "lucide-react";
import {
  formatMoney,
  formatThousands,
  getCurrencyDisplayCode,
  getCurrencySymbol,
} from "@/lib/currency";
import type { BudgetPeriodType } from "@/lib/budgetUtils";
import { getDaysBetween } from "@/lib/budgetUtils";
import { getCache, setCache, CACHE_KEYS, CACHE_TTL } from "@/lib/clientCache";
import { useToast } from "@/components/ui/Toast";
import PageLoading from "@/components/ui/PageLoading";
import WalletTypeIcon from "@/components/ui/WalletTypeIcon";
import CurrencyDropdown from "@/components/admin/savings/CurrencyDropdown";
import { CustomKeypadDrawer, formatKeypadDisplay, safeEvaluateMath } from "@/components/admin/CustomKeypad";
import type {
  SavingsPlanApiResponse,
  WalletOption,
} from "@/components/admin/savings/SavingsPlanTypes";

const PERIOD_OPTIONS: Array<{ value: BudgetPeriodType; label: string }> = [
  { value: "WEEK", label: "Weekly" },
  { value: "MONTH", label: "Monthly" },
  { value: "QUARTER", label: "Quarterly" },
  { value: "YEAR", label: "Yearly" },
  { value: "CUSTOM", label: "Custom" },
];

export default function EditSavingsPlanPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [hasPlan, setHasPlan] = useState(true);
  const [wallets, setWallets] = useState<WalletOption[]>(() => {
    if (typeof window !== "undefined") {
      const cached = getCache<WalletOption[]>(CACHE_KEYS.WALLETS);
      if (cached && Array.isArray(cached)) return cached;
    }
    return [];
  });

  const [name, setName] = useState("Savings Plan");
  const [targetAmount, setTargetAmount] = useState("5000");
  const [currency, setCurrency] = useState("TWD");
  const [periodType, setPeriodType] = useState<BudgetPeriodType>("MONTH");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [minimumBalanceThreshold, setMinimumBalanceThreshold] = useState("0");
  const [preventBelowExpectedBalance, setPreventBelowExpectedBalance] = useState(false);
  const [includedWalletIds, setIncludedWalletIds] = useState<string[]>([]);

  const [keypadField, setKeypadField] = useState<"TARGET" | "MIN_BALANCE" | null>(null);
  const [keypadValue, setKeypadValue] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;

    fetch("/api/finance/savings-plan", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: SavingsPlanApiResponse) => {
        if (ignore) return;
        if (!data?.plan) {
          setHasPlan(false);
          setLoading(false);
          return;
        }
        const plan = data.plan;
        setName(plan.name || "Savings Plan");
        setTargetAmount(String(plan.targetAmount || 5000));
        setCurrency(plan.currency || "TWD");
        setPeriodType(plan.periodType || "MONTH");
        setStartDate(
          plan.startDate ? plan.startDate.slice(0, 10) : new Date().toISOString().slice(0, 10)
        );
        setEndDate(
          plan.endDate ? plan.endDate.slice(0, 10) : new Date().toISOString().slice(0, 10)
        );
        setMinimumBalanceThreshold(
          String((plan.minimumBalanceThreshold ?? 0) + (plan.surplusTriggerThreshold ?? 0))
        );
        setPreventBelowExpectedBalance(Boolean(plan.settings?.preventBelowExpectedBalance));
        setIncludedWalletIds(plan.includedWalletIds || []);
        setLoading(false);
      })
      .catch(() => {
        if (!ignore) {
          setError("Failed to load Savings Plan.");
          setLoading(false);
        }
      });

    fetch("/api/finance/wallets")
      .then((r) => r.json())
      .then((walletData) => {
        if (ignore) return;
        const fresh = walletData.wallets ?? [];
        setWallets(fresh);
        if (fresh.length > 0) {
          setCache(CACHE_KEYS.WALLETS, fresh, CACHE_TTL.WALLETS);
        }
      })
      .catch(() => {});

    return () => {
      ignore = true;
    };
  }, []);

  const toggleWallet = (id: string) => {
    setIncludedWalletIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const openKeypad = (field: "TARGET" | "MIN_BALANCE", currentVal: string) => {
    setKeypadField(field);
    setKeypadValue(currentVal === "0" ? "" : currentVal);
  };

  const commitKeypad = () => {
    if (!keypadField) return;
    const evaluated = keypadValue ? safeEvaluateMath(keypadValue) : "0";
    const num = Math.max(0, Number(evaluated) || 0);
    if (keypadField === "TARGET") {
      setTargetAmount(num > 0 ? String(num) : "0");
    } else {
      setMinimumBalanceThreshold(String(num));
    }
    setKeypadField(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedTarget = Number(targetAmount);
    const parsedMinBalance = Number(minimumBalanceThreshold || 0);

    if (!Number.isFinite(parsedTarget) || parsedTarget <= 0) {
      setError("Target savings goal must be greater than 0.");
      return;
    }
    if (!Number.isFinite(parsedMinBalance) || parsedMinBalance < 0) {
      setError("Minimum balance threshold cannot be negative.");
      return;
    }
    if (periodType === "CUSTOM" && (!startDate || !endDate || startDate > endDate)) {
      setError("Please select a valid custom date range.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/finance/savings-plan", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim() || "Savings Plan",
          targetAmount: parsedTarget,
          currency,
          periodType,
          startDate: periodType === "CUSTOM" ? startDate : undefined,
          endDate: periodType === "CUSTOM" ? endDate : undefined,
          triggerMode: "MINIMUM_BALANCE",
          minimumBalanceThreshold: parsedMinBalance,
          surplusTriggerThreshold: 0,
          settings: {
            preventBelowExpectedBalance,
          },
          includedWalletIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save Savings Plan.");
        return;
      }
      toast("Savings Plan updated", "success");
      router.push("/account/savings-plan");
    } catch {
      setError("Network error while saving Savings Plan.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <PageLoading
        title="Loading Savings Plan..."
        subtitle="Preparing plan configuration"
      />
    );
  }

  if (!hasPlan) {
    return (
      <div className="px-4 pt-3 pb-nav-safe max-w-lg mx-auto space-y-4">
        <div className="flex items-center justify-between py-1">
          <Link
            href="/account/savings-plan"
            className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-300 hover:text-white transition-colors"
            title="Back to Savings Plan"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <h1 className="text-white text-base font-bold tracking-tight">Configure Savings Plan</h1>
          <div className="w-9" />
        </div>

        <div className="money-card p-6 bg-[#141519] border border-white/8 rounded-3xl text-center space-y-3">
          <p className="text-sm text-slate-300 font-medium">
            No active Savings Plan found yet.
          </p>
          <Link
            href="/account/savings-plan"
            className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl text-white text-xs font-bold shadow-lg"
            style={{ background: "var(--color-primary-gradient)" }}
          >
            Set Up Savings Plan
          </Link>
        </div>
      </div>
    );
  }

  const displayCode = getCurrencyDisplayCode(currency);
  const symbol = getCurrencySymbol(currency);

  return (
    <div className="px-4 pt-3 pb-nav-safe max-w-lg mx-auto space-y-4">
      {/* ── Top Bar ──────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between py-1">
        <Link
          href="/account/savings-plan"
          className="w-9 h-9 rounded-full bg-white/6 hover:bg-white/12 flex items-center justify-center text-slate-300 hover:text-white transition-colors"
          title="Back to Savings Plan"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div className="text-center">
          <h1 className="text-white text-base font-bold tracking-tight">
            Configure Savings Plan
          </h1>
          <p className="text-[11px] text-slate-400">
            Set goal, period &amp; trigger threshold
          </p>
        </div>
        <div className="w-9" />
      </div>

      {/* ── Form Card ────────────────────────────────────────────────────── */}
      <form
        onSubmit={handleSubmit}
        className="money-card p-5 bg-[#141519] border border-white/8 rounded-3xl space-y-5"
      >
        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-red-300 text-xs">
            {error}
          </div>
        )}

        {/* Plan Name */}
        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1.5">
            Plan Name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Monthly Savings Plan"
            maxLength={80}
            className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-sm focus:outline-none focus:border-[var(--color-primary)]"
          />
        </div>

        {/* Target Goal + Currency */}
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-1.5">
              <Target className="w-3.5 h-3.5 text-[var(--color-primary-light)]" />
              <span>Target Goal ({displayCode})</span>
            </label>
            <button
              type="button"
              onClick={() => openKeypad("TARGET", targetAmount)}
              className="w-full h-10 flex items-center justify-between px-3.5 rounded-xl bg-white/5 hover:bg-white/8 border border-white/10 text-left transition-colors cursor-pointer"
            >
              <span className="text-xs font-semibold text-slate-400">{symbol}</span>
              <span className="text-sm font-extrabold text-white">
                {targetAmount ? formatThousands(targetAmount) : "0"}
              </span>
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Currency
            </label>
            <CurrencyDropdown value={currency} onChange={setCurrency} />
          </div>
        </div>

        {/* Time Range */}
        <div>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-1.5">
            <Calendar className="w-3.5 h-3.5 text-[var(--color-primary-light)]" />
            <span>Evaluation Period</span>
          </label>
          <div className="grid grid-cols-3 gap-2">
            {PERIOD_OPTIONS.map((opt) => {
              const active = periodType === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setPeriodType(opt.value)}
                  className={`px-2.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                    active
                      ? "text-white"
                      : "bg-white/5 border-white/10 text-slate-400 hover:text-white hover:bg-white/10"
                  }`}
                  style={
                    active
                      ? {
                          backgroundColor: "var(--color-primary-subtle)",
                          borderColor: "var(--color-primary-border)",
                          color: "var(--color-primary-light)",
                        }
                      : undefined
                  }
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {periodType === "CUSTOM" && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Start Date
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-xs focus:outline-none focus:border-[var(--color-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  End Date
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-xs focus:outline-none focus:border-[var(--color-primary)]"
                />
              </div>
            </div>
            {startDate && endDate && startDate <= endDate && (
              <p className="text-[11px] text-[var(--color-primary-light)] font-medium">
                This plan will repeat every{" "}
                <strong>{getDaysBetween(startDate, endDate)}</strong>{" "}
                {getDaysBetween(startDate, endDate) === 1 ? "day" : "days"}.
              </p>
            )}
          </div>
        )}

        {/* Minimum Balance Threshold */}
        <div>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
            <span>Minimum Balance Threshold ({displayCode})</span>
          </label>
          <button
            type="button"
            onClick={() => openKeypad("MIN_BALANCE", minimumBalanceThreshold)}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/8 border border-white/10 text-left transition-colors cursor-pointer"
          >
            <span className="text-xs font-semibold text-slate-400">{symbol}</span>
            <span className="text-base font-extrabold text-white">
              {minimumBalanceThreshold ? formatThousands(minimumBalanceThreshold) : "0"}
            </span>
          </button>
          <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
            Scoped wallet balance above this threshold counts toward your savings and allocations.
          </p>
        </div>

        {/* Savings Plan Settings */}
        <div className="pt-2 border-t border-white/8 space-y-2.5">
          <p className="text-xs font-bold text-white">Savings Plan Settings</p>
          <button
            type="button"
            onClick={() => setPreventBelowExpectedBalance((prev) => !prev)}
            className={`w-full p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-start justify-between gap-3 ${
              preventBelowExpectedBalance
                ? "bg-emerald-500/12 border-emerald-500/35"
                : "bg-white/4 border-white/10 hover:bg-white/6"
            }`}
          >
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-bold text-white">
                Protect Threshold + Claimed Savings
              </p>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Block creating or editing transactions that would drop your scoped balance below
                Threshold + Claimed Savings.
              </p>
            </div>
            <div
              className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 mt-0.5 ${
                preventBelowExpectedBalance ? "bg-emerald-500" : "bg-white/15"
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  preventBelowExpectedBalance ? "translate-x-4" : "translate-x-0"
                }`}
              />
            </div>
          </button>
        </div>

        {/* Included Wallets */}
        {wallets.length > 0 && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                <WalletIcon className="w-3.5 h-3.5 text-[var(--color-primary-light)]" />
                <span>Included Wallets</span>
              </label>
              {includedWalletIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIncludedWalletIds([])}
                  className="text-[11px] font-semibold text-[var(--color-primary-light)] cursor-pointer"
                >
                  Use All Wallets
                </button>
              )}
            </div>
            <div className="flex flex-col gap-2">
              {wallets.map((w) => {
                const selected = includedWalletIds.includes(w._id);
                return (
                  <button
                    key={w._id}
                    type="button"
                    onClick={() => toggleWallet(w._id)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer text-left ${
                      selected
                        ? "bg-emerald-500/15 border-emerald-500/45 text-emerald-200 shadow-[0_0_12px_rgba(16,185,129,0.14)]"
                        : "bg-white/4 border-white/10 text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span
                        className={`shrink-0 transition-all duration-200 ${
                          selected
                            ? "opacity-100 brightness-110 ring-1 ring-emerald-400/50 rounded-md"
                            : "opacity-55 grayscale-[30%]"
                        }`}
                      >
                        <WalletTypeIcon type={w.type} size="xs" />
                      </span>
                      <span className="truncate">{w.name}</span>
                      {selected && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      )}
                    </div>
                    <span
                      className={`shrink-0 text-xs font-bold tabular-nums ${
                        selected ? "text-emerald-300" : "text-slate-400"
                      }`}
                    >
                      {formatMoney(w.balance, w.currency)}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              {includedWalletIds.length === 0
                ? "All wallets are currently included."
                : `${includedWalletIds.length} wallet${includedWalletIds.length === 1 ? "" : "s"} selected.`}
            </p>
          </div>
        )}

        <div className="flex items-center gap-3 pt-2">
          <Link
            href="/account/savings-plan"
            className="flex-1 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-sm font-semibold transition-colors text-center"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 py-2.5 rounded-xl text-white text-sm font-bold shadow-lg transition-all cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
            style={{ background: "var(--color-primary-gradient)" }}
          >
            <Save className="w-4 h-4" />
            <span>{submitting ? "Saving..." : "Save Plan"}</span>
          </button>
        </div>
      </form>

      {/* Custom Keypad Drawer */}
      <CustomKeypadDrawer
        isOpen={Boolean(keypadField)}
        onClose={() => setKeypadField(null)}
        title={keypadField === "TARGET" ? "Target Savings Goal" : "Minimum Balance Threshold"}
        currencyCode={displayCode}
        displayValue={formatKeypadDisplay(keypadValue)}
        value={keypadValue}
        onChange={setKeypadValue}
        onSubmit={commitKeypad}
        quickOptions="none"
        clearValue="0"
        overlayClassName="bg-black/50"
        panelClassName="pb-6"
        footer={
          <div className="px-2 pt-3 pb-2 border-t border-white/8 mt-2">
            <button
              type="button"
              onClick={commitKeypad}
              className="w-full py-3.5 rounded-full bg-[#26282f] hover:bg-[#32353e] active:bg-[#1f2026] text-white font-bold text-sm tracking-wide transition-all shadow-md text-center cursor-pointer"
            >
              Done
            </button>
          </div>
        }
      />
    </div>
  );
}
