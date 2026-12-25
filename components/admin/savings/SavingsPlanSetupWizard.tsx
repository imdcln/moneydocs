"use client";

import { useState, useMemo } from "react";
import {
  PiggyBank,
  Wallet as WalletIcon,
  Calendar,
  ShieldAlert,
  Layers,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  Plus,
  Trash2,
  SplitSquareHorizontal,
  AlertTriangle,
  Sparkles,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import {
  formatMoney,
  formatThousands,
  getCurrencyDisplayCode,
  getCurrencySymbol,
} from "@/lib/currency";
import type { BudgetPeriodType } from "@/lib/budgetUtils";
import { getDaysBetween } from "@/lib/budgetUtils";
import {
  compactPriorityRanks,
  splitEvenlyForRank,
  validateRankPercentages,
  type SavingsAllocationInput,
} from "@/lib/savingsPlanUtils";
import WalletTypeIcon from "@/components/ui/WalletTypeIcon";
import { useLanguage } from "@/context/LanguageContext";
import CurrencyDropdown from "./CurrencyDropdown";
import { CustomKeypadDrawer, formatKeypadDisplay, safeEvaluateMath } from "@/components/admin/CustomKeypad";
import type { SafetyFloorMode, WalletOption } from "./SavingsPlanTypes";

interface SavingsPlanSetupWizardProps {
  wallets: WalletOption[];
  defaultCurrency?: string;
  onCreated: () => void;
}

interface DraftAllocation extends SavingsAllocationInput {
  clientId: string;
}

type KeypadTarget =
  | { kind: "TARGET" }
  | { kind: "THRESHOLD" }
  | { kind: "MIN_BALANCE" }
  | { kind: "ALLOC_TARGET"; clientId: string }
  | { kind: "ALLOC_PCT"; clientId: string }
  | null;

const PERIOD_OPTIONS: Array<{ value: BudgetPeriodType; label: string; labelId: string }> = [
  { value: "WEEK", label: "Weekly", labelId: "Mingguan" },
  { value: "MONTH", label: "Monthly", labelId: "Bulanan" },
  { value: "QUARTER", label: "Quarterly", labelId: "Kuartalan" },
  { value: "YEAR", label: "Yearly", labelId: "Tahunan" },
  { value: "CUSTOM", label: "Custom", labelId: "Kustom" },
];

export default function SavingsPlanSetupWizard({
  wallets,
  defaultCurrency = "TWD",
  onCreated,
}: SavingsPlanSetupWizardProps) {
  const { language, tr } = useLanguage();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Step 1: Wallets Included
  const [walletMode, setWalletMode] = useState<"ALL" | "SELECTED">("ALL");
  const [selectedWalletIds, setSelectedWalletIds] = useState<string[]>([]);

  // Step 2: Time Range & Target Goal
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState(
    defaultCurrency === "NTD" ? "TWD" : defaultCurrency || "TWD"
  );
  const [periodType, setPeriodType] = useState<BudgetPeriodType>("MONTH");
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(new Date().toISOString().slice(0, 10));
  const [targetAmount, setTargetAmount] = useState("");

  // Step 3: Minimum Balance Threshold & Settings
  const [minimumBalanceThreshold, setMinimumBalanceThreshold] = useState("0");
  const [safetyFloorMode, setSafetyFloorMode] = useState<SafetyFloorMode>("WARN");

  // Step 4: Optional Allocations
  const [allocations, setAllocations] = useState<DraftAllocation[]>([]);

  // Custom Keypad state
  const [keypadTarget, setKeypadTarget] = useState<KeypadTarget>(null);
  const [keypadValue, setKeypadValue] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const displayCode = getCurrencyDisplayCode(currency);
  const symbol = getCurrencySymbol(currency);

  const openKeypad = (target: KeypadTarget, initialVal: string) => {
    setKeypadTarget(target);
    setKeypadValue(initialVal === "0" ? "" : initialVal);
  };

  const commitKeypad = () => {
    if (!keypadTarget) return;
    const evaluated = keypadValue ? safeEvaluateMath(keypadValue) : "0";
    const num = Math.max(0, Number(evaluated) || 0);

    if (keypadTarget.kind === "TARGET") {
      setTargetAmount(num > 0 ? String(num) : "");
    } else if (keypadTarget.kind === "MIN_BALANCE") {
      setMinimumBalanceThreshold(String(num));
    } else if (keypadTarget.kind === "ALLOC_TARGET") {
      setAllocations((prev) =>
        prev.map((a) =>
          a.clientId === keypadTarget.clientId
            ? { ...a, targetAmount: Math.max(1, num) }
            : a
        )
      );
    } else if (keypadTarget.kind === "ALLOC_PCT") {
      const clamped = Math.max(0, Math.min(100, Math.round(num * 100) / 100));
      setAllocations((prev) =>
        prev.map((a) =>
          a.clientId === keypadTarget.clientId ? { ...a, percentage: clamped } : a
        )
      );
    }

    setKeypadTarget(null);
  };

  const toggleWallet = (id: string) => {
    setSelectedWalletIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const rankGroups = useMemo(() => {
    const map = new Map<number, DraftAllocation[]>();
    allocations.forEach((a) => {
      const rank = Math.max(1, Math.floor(a.priorityRank || 1));
      const list = map.get(rank) || [];
      list.push(a);
      map.set(rank, list);
    });
    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([rank, group]) => {
        const sum =
          Math.round(group.reduce((acc, it) => acc + (Number(it.percentage) || 0), 0) * 100) /
          100;
        const isShared = group.length >= 2;
        const isValid = !isShared || Math.abs(sum - 100) <= 0.001;
        return { rank, items: group, sum, isShared, isValid };
      });
  }, [allocations]);

  const rankValidation = useMemo(() => validateRankPercentages(allocations), [allocations]);

  const addItemToRank = (targetRank: number) => {
    setAllocations((prev) => {
      const next = compactPriorityRanks([
        ...prev,
        {
          clientId: `draft_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: "",
          targetAmount: 1000,
          priorityRank: targetRank,
          percentage: 100,
          order: prev.length,
        },
      ]);
      // Auto-split evenly when 2+ items share this rank
      const rankItems = next.filter((a) => a.priorityRank === targetRank);
      if (rankItems.length >= 2) {
        const splits = splitEvenlyForRank(rankItems.length);
        let idx = 0;
        return next.map((a) => {
          if (a.priorityRank === targetRank) {
            const pct = splits[idx] ?? 0;
            idx += 1;
            return { ...a, percentage: pct };
          }
          return a;
        });
      }
      return next;
    });
  };

  const moveItemToRank = (clientId: string, newRank: number) => {
    setAllocations((prev) =>
      compactPriorityRanks(
        prev.map((a) =>
          a.clientId === clientId ? { ...a, priorityRank: Math.max(1, newRank) } : a
        )
      )
    );
  };

  const removeDraftItem = (clientId: string) => {
    setAllocations((prev) => compactPriorityRanks(prev.filter((it) => it.clientId !== clientId)));
  };

  const handleSplitEvenly = (rank: number) => {
    const count = allocations.filter((a) => a.priorityRank === rank).length;
    if (count === 0) return;
    const splits = splitEvenlyForRank(count);
    let idx = 0;
    setAllocations((prev) =>
      prev.map((a) => {
        if (a.priorityRank === rank) {
          const pct = splits[idx] ?? 0;
          idx += 1;
          return { ...a, percentage: pct };
        }
        return a;
      })
    );
  };

  const handleNext = () => {
    setError(null);
    if (step === 1) {
      if (walletMode === "SELECTED" && selectedWalletIds.length === 0) {
        setError(tr("Select at least one wallet or choose All Wallets.", "Pilih minimal satu dompet atau pilih Semua Dompet."));
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      const parsedTarget = Number(targetAmount);
      if (!Number.isFinite(parsedTarget) || parsedTarget <= 0) {
        setError(tr("Enter a valid target savings goal greater than 0.", "Masukkan target tabungan yang valid lebih dari 0."));
        return;
      }
      if (periodType === "CUSTOM" && (!startDate || !endDate || startDate > endDate)) {
        setError(tr("Please select a valid custom date range.", "Silakan pilih rentang tanggal kustom yang valid."));
        return;
      }
      setStep(3);
      return;
    }
    if (step === 3) {
      const parsedMinBalance = Number(minimumBalanceThreshold || 0);
      if (!Number.isFinite(parsedMinBalance) || parsedMinBalance < 0) {
        setError(tr("Minimum balance threshold cannot be negative.", "Batas saldo minimum tidak boleh negatif."));
        return;
      }
      setStep(4);
    }
  };

  const handleCreatePlan = async (skipAllocations = false) => {
    setError(null);

    if (!skipAllocations && allocations.length > 0) {
      for (let i = 0; i < allocations.length; i++) {
        const a = allocations[i];
        if (!a.name.trim()) {
          setError(tr(`Allocation #${i + 1} needs a name.`, `Alokasi #${i + 1} harus memiliki nama.`));
          return;
        }
        if (!Number.isFinite(Number(a.targetAmount)) || Number(a.targetAmount) <= 0) {
          setError(
            tr(
              `"${a.name}" needs a target goal greater than 0.`,
              `"${a.name}" harus memiliki target lebih dari 0.`
            )
          );
          return;
        }
      }
      if (!rankValidation.valid) {
        setError(
          rankValidation.errors[0]?.message ||
            tr("Shared-rank percentages must sum to 100%.", "Persentase peringkat bersama harus berjumlah 100%.")
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/finance/savings-plan", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim() || "My Savings Plan",
          targetAmount: Number(targetAmount),
          currency,
          periodType,
          startDate: periodType === "CUSTOM" ? startDate : undefined,
          endDate: periodType === "CUSTOM" ? endDate : undefined,
          includedWalletIds: walletMode === "SELECTED" ? selectedWalletIds : [],
          triggerMode: "MINIMUM_BALANCE",
          minimumBalanceThreshold: Number(minimumBalanceThreshold || 0),
          surplusTriggerThreshold: 0,
          settings: {
            safetyFloorMode,
            preventBelowExpectedBalance: safetyFloorMode === "CONFIRM",
          },
          allocations: skipAllocations
            ? []
            : allocations.map((a, idx) => ({
                name: a.name.trim(),
                targetAmount: Number(a.targetAmount),
                priorityRank: Math.max(1, Math.floor(Number(a.priorityRank) || 1)),
                percentage: Number(a.percentage) || 0,
                order: idx,
              })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || tr("Failed to create Savings Plan.", "Gagal membuat Rencana Tabungan."));
        return;
      }
      onCreated();
    } catch {
      setError(tr("Network error while creating Savings Plan.", "Kesalahan jaringan saat membuat Rencana Tabungan."));
    } finally {
      setSubmitting(false);
    }
  };

  const STEP_LABELS = [
    { num: 1, title: tr("Wallets", "Dompet") },
    { num: 2, title: tr("Goal & Time", "Target & Waktu") },
    { num: 3, title: tr("Gate & Settings", "Batas & Pengaturan") },
    { num: 4, title: tr("Allocations", "Alokasi") },
  ] as const;

  const keypadTitle =
    keypadTarget?.kind === "TARGET"
      ? tr("Target Savings Goal", "Target Tabungan")
      : keypadTarget?.kind === "MIN_BALANCE"
      ? tr("Minimum Balance Gate", "Batas Saldo Minimum")
      : keypadTarget?.kind === "ALLOC_PCT"
      ? tr("Split Percentage (%)", "Persentase Pembagian (%)")
      : tr("Allocation Target", "Target Alokasi");

  return (
    <div className="w-full space-y-4 animate-fade-in">
      {/* Intro Hero */}
      <div className="money-card w-full p-5 bg-[#141519] border border-white/8 rounded-3xl space-y-4">
        <div className="flex items-center gap-3">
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
          <div>
            <h2 className="text-white font-bold text-base">{tr("Start Your Savings Plan", "Mulai Rencana Tabungan Anda")}</h2>
            <p className="text-xs text-slate-400">
              {tr("Choose wallets, time range, surplus gate & optional goals", "Pilih dompet, rentang waktu, batas surplus & target opsional")}
            </p>
          </div>
        </div>

        {/* 4-Step Progress Bar */}
        <div className="grid grid-cols-4 gap-2 pt-1">
          {STEP_LABELS.map((s) => {
            const active = step === s.num;
            const completed = step > s.num;
            return (
              <div key={s.num} className="space-y-1.5">
                <div
                  className={`h-1.5 rounded-full transition-all ${
                    completed
                      ? "bg-emerald-400"
                      : active
                      ? "bg-[var(--color-primary)]"
                      : "bg-white/10"
                  }`}
                />
                <p
                  className={`text-[10px] font-bold text-center truncate ${
                    active ? "text-white" : completed ? "text-emerald-400" : "text-slate-500"
                  }`}
                >
                  {s.num}. {s.title}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Step Card */}
      <div className="money-card w-full p-5 bg-[#141519] border border-white/8 rounded-3xl space-y-4">
        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-red-300 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* ── STEP 1: Wallets Included ────────────────────────────────────── */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <WalletIcon className="w-4 h-4 text-[var(--color-primary-light)]" />
              <h3 className="text-white font-bold text-sm">{tr("Which wallets should be included?", "Dompet mana yang ingin disertakan?")}</h3>
            </div>
            <p className="text-xs text-slate-400">
              {tr(
                "Only income, expenses, and budgets from the included wallets will count toward your period surplus.",
                "Hanya pemasukan, pengeluaran, dan anggaran dari dompet yang disertakan yang dihitung ke dalam surplus periode Anda."
              )}
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setWalletMode("ALL")}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  walletMode === "ALL"
                    ? "border-[var(--color-primary-border)] bg-[var(--color-primary-subtle)] text-white"
                    : "border-white/10 bg-white/4 text-slate-400 hover:text-white"
                }`}
              >
                <p className="text-xs font-bold">{tr("All Wallets", "Semua Dompet")}</p>
                <p className="text-[11px] opacity-80 mt-0.5">{tr("Track everything", "Pantau semuanya")}</p>
              </button>

              <button
                type="button"
                onClick={() => setWalletMode("SELECTED")}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  walletMode === "SELECTED"
                    ? "border-[var(--color-primary-border)] bg-[var(--color-primary-subtle)] text-white"
                    : "border-white/10 bg-white/4 text-slate-400 hover:text-white"
                }`}
              >
                <p className="text-xs font-bold">{tr("Specific Wallets", "Dompet Tertentu")}</p>
                <p className="text-[11px] opacity-80 mt-0.5">{tr("Choose manually", "Pilih manual")}</p>
              </button>
            </div>

            {walletMode === "SELECTED" && (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {wallets.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-4">
                    {tr("No wallets found yet. You can still use All Wallets.", "Belum ada dompet. Anda tetap bisa menggunakan Semua Dompet.")}
                  </p>
                ) : (
                  wallets.map((w) => {
                    const checked = selectedWalletIds.includes(w._id);
                    return (
                      <button
                        key={w._id}
                        type="button"
                        onClick={() => toggleWallet(w._id)}
                        className={`w-full flex items-center justify-between p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                          checked
                            ? "bg-emerald-500/12 border-emerald-500/45 text-white shadow-[0_0_16px_rgba(16,185,129,0.12)]"
                            : "bg-white/3 border-white/8 text-slate-400 hover:bg-white/6 hover:text-slate-200"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`transition-all duration-200 ${
                              checked
                                ? "opacity-100 brightness-110 ring-2 ring-emerald-400/50 rounded-lg"
                                : "opacity-55 grayscale-[30%]"
                            }`}
                          >
                            <WalletTypeIcon type={w.type} size="sm" />
                          </div>
                          <div>
                            <p className={`text-xs font-bold ${checked ? "text-white" : "text-slate-300"}`}>
                              {w.name}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {formatMoney(w.balance, w.currency)}
                            </p>
                          </div>
                        </div>
                        <div
                          className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                            checked
                              ? "bg-emerald-500 border-emerald-400 text-white"
                              : "border-white/20"
                          }`}
                        >
                          {checked && <CheckCircle2 className="w-3.5 h-3.5" />}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}

        {/* ── STEP 2: Time Range & Target Goal ───────────────────────────── */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[var(--color-primary-light)]" />
              <h3 className="text-white font-bold text-sm">{tr("Set Time Range & Target Goal", "Atur Rentang Waktu & Target Tabungan")}</h3>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                {tr("Plan Name", "Nama Rencana")}
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={tr("e.g. Monthly Savings Plan", "mis. Rencana Tabungan Bulanan")}
                maxLength={80}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-sm focus:outline-none focus:border-[var(--color-primary)]"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  {tr(`Target Goal (${displayCode})`, `Target Tabungan (${displayCode})`)}
                </label>
                <button
                  type="button"
                  onClick={() => openKeypad({ kind: "TARGET" }, targetAmount)}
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
                  {tr("Currency", "Mata Uang")}
                </label>
                <CurrencyDropdown value={currency} onChange={setCurrency} />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                {tr("Evaluation Period", "Periode Evaluasi")}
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
                          : "bg-white/5 border-white/10 text-slate-400 hover:text-white"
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
                      {language === "id" ? opt.labelId : opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {periodType === "CUSTOM" && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                      {tr("Start Date", "Tanggal Mulai")}
                    </label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                      {tr("End Date", "Tanggal Selesai")}
                    </label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-xs"
                    />
                  </div>
                </div>
                {startDate && endDate && startDate <= endDate && (
                  <p className="text-[11px] text-[var(--color-primary-light)] font-medium">
                    {language === "id" ? (
                      <>
                        Rencana ini akan berulang setiap{" "}
                        <strong>{getDaysBetween(startDate, endDate)}</strong> hari.
                      </>
                    ) : (
                      <>
                        This plan will repeat every{" "}
                        <strong>{getDaysBetween(startDate, endDate)}</strong>{" "}
                        {getDaysBetween(startDate, endDate) === 1 ? "day" : "days"}.
                      </>
                    )}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── STEP 3: Minimum Balance Gate & Plan Settings ──────────────── */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-400" />
              <h3 className="text-white font-bold text-sm">{tr("Minimum Balance Gate & Settings", "Batas Saldo Minimum & Pengaturan")}</h3>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300 block">
                {tr(`Minimum Balance Threshold (${displayCode})`, `Batas Saldo Minimum (${displayCode})`)}
              </label>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                {tr(
                  "Your scoped wallet balance above this threshold counts toward your savings and allocations.",
                  "Saldo dompet terpilih di atas batas ini akan dihitung ke dalam tabungan dan alokasi Anda."
                )}
              </p>
              <button
                type="button"
                onClick={() => openKeypad({ kind: "MIN_BALANCE" }, minimumBalanceThreshold)}
                className="w-full flex items-center justify-between px-4 py-3 rounded-2xl bg-white/5 hover:bg-white/8 border border-white/10 text-left transition-colors cursor-pointer"
              >
                <span className="text-xs font-semibold text-slate-400">{symbol}</span>
                <span className="text-lg font-extrabold text-white">
                  {minimumBalanceThreshold ? formatThousands(minimumBalanceThreshold) : "0"}
                </span>
              </button>
            </div>

            {/* Savings Plan Settings Section */}
            <div className="pt-2 border-t border-white/8 space-y-2.5">
              <div>
                <p className="text-xs font-bold text-white">{tr("Safety Floor Alert", "Peringatan Batas Aman")}</p>
                <p className="text-[11px] text-slate-400 leading-relaxed mt-0.5">
                  {tr(
                    "Choose what happens when a transaction drops your scoped balance below Safety Floor + Claimables. Real spending is never dead-end blocked.",
                    "Pilih tindakan saat transaksi menurunkan saldo terpilih Anda di bawah Batas Aman + Klaim. Pengeluaran nyata tidak pernah diblokir."
                  )}
                </p>
              </div>
              <div className="space-y-2">
                {(
                  [
                    {
                      value: "WARN" as SafetyFloorMode,
                      label: tr("Warn (Recommended)", "Peringatan (Disarankan)"),
                      desc: tr(
                        "Always saves the transaction and shows a calm warning notice.",
                        "Selalu menyimpan transaksi dan menampilkan pemberitahuan peringatan."
                      ),
                    },
                    {
                      value: "CONFIRM" as SafetyFloorMode,
                      label: tr("Confirm Before Saving", "Konfirmasi Sebelum Menyimpan"),
                      desc: tr(
                        "Asks “Save anyway?” so you pause first without blocking real logs.",
                        "Menanyakan “Tetap simpan?” agar Anda meninjau dulu tanpa memblokir catatan."
                      ),
                    },
                    {
                      value: "OFF" as SafetyFloorMode,
                      label: tr("Off", "Nonaktif"),
                      desc: tr(
                        "Track transactions silently with no safety floor alerts.",
                        "Catat transaksi secara diam-diam tanpa peringatan batas aman."
                      ),
                    },
                  ]
                ).map((opt) => {
                  const active = safetyFloorMode === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSafetyFloorMode(opt.value)}
                      className={`w-full p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-start justify-between gap-3 ${
                        active
                          ? opt.value === "CONFIRM"
                            ? "bg-amber-500/12 border-amber-500/40"
                            : "bg-emerald-500/12 border-emerald-500/35"
                          : "bg-white/4 border-white/10 hover:bg-white/6"
                      }`}
                    >
                      <div className="space-y-0.5 min-w-0">
                        <p className="text-xs font-bold text-white">{opt.label}</p>
                        <p className="text-[11px] text-slate-400 leading-relaxed">{opt.desc}</p>
                      </div>
                      <span
                        className={`w-4 h-4 rounded-full border-2 shrink-0 mt-0.5 flex items-center justify-center ${
                          active
                            ? opt.value === "CONFIRM"
                              ? "border-amber-400 bg-amber-400"
                              : "border-emerald-400 bg-emerald-400"
                            : "border-white/25"
                        }`}
                      >
                        {active && <span className="w-1.5 h-1.5 rounded-full bg-[#141519]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ── STEP 4: Optional Allocations (Tiered Priority System) ───────── */}
        {step === 4 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[var(--color-primary-light)]" />
                <h3 className="text-white font-bold text-sm">{tr("Allocations (Optional)", "Alokasi (Opsional)")}</h3>
              </div>
              <button
                type="button"
                onClick={() => addItemToRank(rankGroups.length + 1)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/8 hover:bg-white/14 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{tr("New Priority Tier", "Tingkat Prioritas Baru")}</span>
              </button>
            </div>

            <p className="text-xs text-slate-400">
              {tr(
                "Priority #1 fills first. Add multiple goals to the same priority tier to split funds by percentage, or skip for now.",
                "Prioritas #1 terisi lebih dulu. Tambahkan beberapa target pada tingkat yang sama untuk membagi dana berdasarkan persentase, atau lewati dulu."
              )}
            </p>

            {allocations.length === 0 ? (
              <div className="p-4 rounded-2xl bg-white/4 border border-white/8 text-center space-y-2">
                <Sparkles className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-xs text-slate-400">
                  {tr(
                    "No allocations added yet. You can skip and configure them anytime.",
                    "Belum ada alokasi ditambahkan. Anda bisa melewatinya dan mengaturnya kapan saja."
                  )}
                </p>
              </div>
            ) : (
              <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                {rankGroups.map((group) => (
                  <div
                    key={group.rank}
                    className="p-3 rounded-2xl bg-white/4 border border-white/10 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span
                          className="px-2 py-0.5 rounded-lg text-[11px] font-extrabold"
                          style={{
                            backgroundColor: "var(--color-primary-subtle)",
                            color: "var(--color-primary-light)",
                          }}
                        >
                          {tr(`Priority #${group.rank}`, `Prioritas #${group.rank}`)}
                        </span>
                        {group.isShared && (
                          <span
                            className={`text-[11px] font-bold ${
                              group.isValid ? "text-emerald-400" : "text-amber-300"
                            }`}
                          >
                            {group.sum}% {group.isValid ? "✓" : tr("(Need 100%)", "(Harus 100%)")}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {group.isShared && (
                          <button
                            type="button"
                            onClick={() => handleSplitEvenly(group.rank)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/10 text-white text-[10px] font-semibold cursor-pointer"
                          >
                            <SplitSquareHorizontal className="w-3 h-3" />
                            {tr("Split Evenly", "Bagi Rata")}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => addItemToRank(group.rank)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/8 hover:bg-white/14 text-slate-200 text-[10px] font-semibold cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          {tr("Share Rank", "Bagikan Peringkat")}
                        </button>
                      </div>
                    </div>

                    {group.items.map((a) => (
                      <div
                        key={a.clientId}
                        className="p-2.5 rounded-xl bg-[#141519] border border-white/8 space-y-2"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={a.name}
                            onChange={(e) =>
                              setAllocations((prev) =>
                                prev.map((it) =>
                                  it.clientId === a.clientId ? { ...it, name: e.target.value } : it
                                )
                              )
                            }
                            placeholder={tr("Goal name (e.g. Emergency Fund)", "Nama target (mis. Dana Darurat)")}
                            className="flex-1 px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 text-white text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => moveItemToRank(a.clientId, group.rank - 1)}
                            disabled={group.rank <= 1}
                            className="p-1.5 rounded-lg bg-white/5 text-slate-300 disabled:opacity-30 cursor-pointer"
                            title={tr("Move to higher priority", "Pindah ke prioritas lebih tinggi")}
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveItemToRank(a.clientId, group.rank + 1)}
                            className="p-1.5 rounded-lg bg-white/5 text-slate-300 cursor-pointer"
                            title={tr("Move to lower priority", "Pindah ke prioritas lebih rendah")}
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeDraftItem(a.clientId)}
                            className="p-1.5 rounded-lg bg-red-500/10 text-red-400 cursor-pointer"
                            title={tr("Remove", "Hapus")}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              openKeypad(
                                { kind: "ALLOC_TARGET", clientId: a.clientId },
                                String(a.targetAmount || 0)
                              )
                            }
                            className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs cursor-pointer"
                          >
                            <span className="text-slate-400">{symbol}</span>
                            <span className="text-white font-bold">
                              {formatThousands(a.targetAmount || 0)}
                            </span>
                          </button>

                          {group.isShared ? (
                            <button
                              type="button"
                              onClick={() =>
                                openKeypad(
                                  { kind: "ALLOC_PCT", clientId: a.clientId },
                                  String(a.percentage || 0)
                                )
                              }
                              className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs cursor-pointer"
                            >
                              <span className="text-slate-400">{tr("Split", "Porsi")}</span>
                              <span className="text-white font-bold">{a.percentage}%</span>
                            </button>
                          ) : (
                            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white/4 border border-white/6 text-xs text-slate-400">
                              <span>{tr("Split", "Porsi")}</span>
                              <span className="font-bold">100%</span>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Navigation Footer */}
        <div className="flex items-center gap-2.5 pt-2">
          {step > 1 && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : s));
              }}
              className="px-4 py-2.5 rounded-xl bg-white/6 hover:bg-white/10 text-slate-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{tr("Back", "Kembali")}</span>
            </button>
          )}

          {step < 4 ? (
            <button
              type="button"
              onClick={handleNext}
              className="flex-1 py-2.5 rounded-xl text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-lg cursor-pointer"
              style={{ background: "var(--color-primary-gradient)" }}
            >
              <span>{tr("Continue", "Lanjutkan")}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : allocations.length === 0 ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleCreatePlan(true)}
              className="flex-1 py-2.5 rounded-xl text-white text-xs font-bold shadow-lg cursor-pointer disabled:opacity-50"
              style={{ background: "var(--color-primary-gradient)" }}
            >
              {submitting ? tr("Creating...", "Membuat...") : tr("Skip & Start Plan", "Lewati & Mulai Rencana")}
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting || !rankValidation.valid}
              onClick={() => handleCreatePlan(false)}
              className="flex-1 py-2.5 rounded-xl text-white text-xs font-bold shadow-lg cursor-pointer disabled:opacity-45"
              style={{ background: "var(--color-primary-gradient)" }}
            >
              {submitting ? tr("Creating...", "Membuat...") : tr("Start Savings Plan", "Mulai Rencana Tabungan")}
            </button>
          )}
        </div>
      </div>

      {/* Custom Keypad Drawer */}
      <CustomKeypadDrawer
        isOpen={Boolean(keypadTarget)}
        onClose={() => setKeypadTarget(null)}
        title={keypadTitle}
        currencyCode={keypadTarget?.kind === "ALLOC_PCT" ? "%" : displayCode}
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
              {tr("Done", "Selesai")}
            </button>
          </div>
        }
      />
    </div>
  );
}
