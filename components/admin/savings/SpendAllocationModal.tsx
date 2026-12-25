"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  ChevronRight,
  ChevronDown,
  Check,
  AlignLeft,
  PiggyBank,
  AlertTriangle,
  Info,
} from "lucide-react";
import {
  formatMoney,
  formatThousands,
  getCurrencyDisplayCode,
  getCurrencySymbol,
} from "@/lib/currency";
import { getCategoryDisplayName } from "@/lib/categories";
import WalletTypeIcon from "@/components/ui/WalletTypeIcon";
import CategoryIcon from "@/components/ui/CategoryIcon";
import CategoryPickerModal from "@/components/admin/CategoryPickerModal";
import {
  CustomKeypadDrawer,
  formatKeypadDisplay,
  safeEvaluateMath,
} from "@/components/admin/CustomKeypad";
import { useKeyboardOffset } from "@/hooks/useKeyboardOffset";
import { useLanguage } from "@/context/LanguageContext";
import { translateCategoryName } from "@/lib/i18n";
import type { WalletOption } from "./SavingsPlanTypes";

interface SpendAllocationModalProps {
  isOpen: boolean;
  onClose: () => void;
  wallets: WalletOption[];
  includedWalletIds?: string[];
  planCurrency: string;
  allocationId?: string;
  claimableId?: string;
  allocationName: string;
  remainingSpendable: number;
  goalTotalTarget?: number;
  alreadySpent?: number;
  isInProgress?: boolean;
  onSuccess: (savingsNotice?: string) => void;
}

export default function SpendAllocationModal({
  isOpen,
  onClose,
  wallets,
  includedWalletIds = [],
  planCurrency,
  allocationId,
  claimableId,
  allocationName,
  remainingSpendable,
  goalTotalTarget,
  alreadySpent = 0,
  isInProgress = false,
  onSuccess,
}: SpendAllocationModalProps) {
  const { language, tr } = useLanguage();
  const keyboardHeight = useKeyboardOffset();
  const [mounted, setMounted] = useState(false);

  // Only allow wallets included in the selected Savings Plan scope
  const scopedWallets = useMemo(() => {
    if (!includedWalletIds || includedWalletIds.length === 0) return wallets;
    return wallets.filter((w) => includedWalletIds.includes(w._id));
  }, [wallets, includedWalletIds]);

  const [rawAmount, setRawAmount] = useState(String(remainingSpendable));
  const [isKeypadOpen, setIsKeypadOpen] = useState(false);
  const [selectedWalletId, setSelectedWalletId] = useState<string>("");
  const [isWalletDropdownOpen, setIsWalletDropdownOpen] = useState(false);
  const [category, setCategory] = useState<string>("other_expense");
  const [subCategory, setSubCategory] = useState<string | undefined>(undefined);
  const [isCategoryPickerOpen, setIsCategoryPickerOpen] = useState(false);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const walletDropdownRef = useRef<HTMLDivElement>(null);
  const prevIsOpenRef = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const justOpened = isOpen && !prevIsOpenRef.current;
    prevIsOpenRef.current = isOpen;

    if (justOpened) {
      setRawAmount(String(remainingSpendable));
      const defaultWallet =
        scopedWallets.find((w) => w.isDefault) || scopedWallets[0];
      setSelectedWalletId(defaultWallet?._id || "");
      setIsWalletDropdownOpen(false);
      setCategory("other_expense");
      setSubCategory(undefined);
      setNote("");
      setError(null);
      setIsKeypadOpen(false);
      setIsCategoryPickerOpen(false);
    } else if (isOpen && !selectedWalletId && scopedWallets.length > 0) {
      const defaultWallet =
        scopedWallets.find((w) => w.isDefault) || scopedWallets[0];
      setSelectedWalletId(defaultWallet?._id || "");
    }
  }, [isOpen, remainingSpendable, scopedWallets, selectedWalletId]);

  // Close wallet dropdown when tapping outside
  useEffect(() => {
    if (!isWalletDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        walletDropdownRef.current &&
        !walletDropdownRef.current.contains(e.target as Node)
      ) {
        setIsWalletDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isWalletDropdownOpen]);

  // Lock body scroll while open (mirrors AddTransactionModal behavior)
  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  if (!mounted || typeof document === "undefined") return null;

  const displayCode = getCurrencyDisplayCode(planCurrency);
  const symbol = getCurrencySymbol(planCurrency);
  const selectedWallet = scopedWallets.find((w) => w._id === selectedWalletId);

  const evaluatedRaw = rawAmount ? safeEvaluateMath(rawAmount) : "0";
  const parsedAmount = Math.max(0, Number(evaluatedRaw) || 0);
  const remainingAfterGoalTarget =
    goalTotalTarget && goalTotalTarget > 0
      ? Math.max(0, goalTotalTarget - (alreadySpent + parsedAmount))
      : null;

  const formatDisplayAmount = (val: string) => {
    if (!val) return "0";
    if (/[+\-\u00d7\u00f7*/]/.test(val)) return val;
    const num = Number(val);
    if (!Number.isFinite(num)) return val;
    return formatThousands(num);
  };

  const handleAmountEnter = () => {
    const evaluated = rawAmount ? safeEvaluateMath(rawAmount) : "0";
    const num = Math.max(0, Number(evaluated) || 0);
    setRawAmount(num > 0 ? String(num) : "0");
    setIsKeypadOpen(false);
  };

  const handleSubmit = async () => {
    const evaluated = rawAmount ? safeEvaluateMath(rawAmount) : "0";
    const parsed = Number(evaluated);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError("Please enter an amount greater than 0.");
      return;
    }
    if (parsed > remainingSpendable + 1e-6) {
      setError(
        `Amount cannot exceed available ${formatMoney(remainingSpendable, planCurrency)}.`
      );
      return;
    }
    if (!selectedWalletId) {
      setError("Please select a wallet from your Savings Plan to deduct from.");
      return;
    }

    setSubmitting(true);
    setError(null);
    setIsKeypadOpen(false);
    try {
      const res = await fetch("/api/finance/savings-plan/spend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allocationId: claimableId ? undefined : allocationId,
          claimableId,
          amount: parsed,
          walletId: selectedWalletId,
          category,
          subCategory,
          note: note.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to record goal spending.");
        return;
      }
      onSuccess(json.savingsNotice);
      onClose();
    } catch {
      setError("Network error while recording goal spending.");
    } finally {
      setSubmitting(false);
    }
  };

  const selectedCatLabel = translateCategoryName(
    getCategoryDisplayName(category, subCategory),
    language
  );
  const hasSubCategory = Boolean(subCategory);

  const modalContent = (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[60] flex flex-col justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="spend-alloc-modal-title"
        >
          {/* Full-screen Backdrop */}
          <motion.div
            key="spend-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm"
          />

          {/* Bottom Sheet — Matches AddTransactionModal */}
          <motion.div
            key="spend-sheet"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
            className="relative z-[70] w-full max-w-lg mx-auto bg-[#131418] border-t border-white/10 rounded-t-[2.5rem] shadow-2xl flex flex-col h-[92vh] overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 pt-5 pb-3 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 rounded-full bg-white/5 flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
              <div className="text-center min-w-0 px-2">
                <h2
                  id="spend-alloc-modal-title"
                  className="text-white font-bold text-lg truncate"
                >
                  {claimableId
                    ? tr("Redeem Claimable", "Tukar Klaim")
                    : tr("Spend From Goal", "Gunakan dari Target")}
                </h2>
              </div>
              <div className="w-9 shrink-0" />
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-6 py-2 space-y-5 pb-6">
              {/* Goal Summary Banner */}
              <div className="p-3.5 rounded-2xl bg-[#1b1c21] border border-white/8 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-400">
                      {claimableId
                        ? tr("Protected Claimable Left", "Sisa Klaim Terlindungi")
                        : isInProgress
                        ? tr("Saved So Far (In Progress)", "Tersimpan Sejauh Ini (Berjalan)")
                        : tr("Available to Spend", "Tersedia untuk Digunakan")}
                    </p>
                    <p className="text-white font-bold text-sm mt-0.5 truncate">
                      {allocationName}
                    </p>
                  </div>
                  <p className="text-sky-300 font-extrabold text-base shrink-0 tabular-nums">
                    {formatMoney(remainingSpendable, planCurrency)}
                  </p>
                </div>
                {goalTotalTarget && goalTotalTarget > 0 && !claimableId && (
                  <div className="pt-1.5 border-t border-white/6 flex items-center justify-between text-[11px] text-slate-400">
                    <span>
                      {alreadySpent > 0
                        ? `${formatMoney(alreadySpent, planCurrency)} already spent`
                        : `Goal total: ${formatMoney(goalTotalTarget, planCurrency)}`}
                    </span>
                    {remainingAfterGoalTarget !== null && parsedAmount > 0 && (
                      <span className="text-slate-200 font-semibold">
                        {formatMoney(remainingAfterGoalTarget, planCurrency)} left to finish
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Wallet Row (Mirrors AddTransactionModal — Scoped Wallets Only) */}
              <div className="flex items-center justify-between py-2 border-b border-white/6">
                <div className="flex items-center gap-3 min-w-0">
                  <WalletTypeIcon type={selectedWallet?.type} size="md" />
                  <div className="min-w-0">
                    <p className="text-white font-medium text-sm truncate">
                      {selectedWallet?.name || tr("Select Wallet", "Pilih Dompet")}
                    </p>
                    {selectedWallet && (
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        {formatMoney(selectedWallet.balance, selectedWallet.currency)}
                      </p>
                    )}
                  </div>
                </div>

                {scopedWallets.length > 0 && (
                  <div className="relative shrink-0" ref={walletDropdownRef}>
                    <button
                      type="button"
                      onClick={() => {
                        setIsKeypadOpen(false);
                        setIsWalletDropdownOpen((v) => !v);
                      }}
                      className="flex items-center gap-1.5 bg-[#1d1f25] border border-white/8 hover:border-white/15 rounded-xl px-2.5 py-1.5 transition-colors cursor-pointer"
                    >
                      <span className="text-xs font-semibold text-slate-300">
                        {selectedWallet?.name ?? tr("Select", "Pilih")}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                          isWalletDropdownOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    {isWalletDropdownOpen && (
                      <div className="absolute right-0 top-[calc(100%+8px)] z-[85] w-64 glass-popup bg-[#1a1c23] border border-white/10 rounded-2xl shadow-2xl overflow-hidden animate-fade-in">
                        <div className="max-h-64 overflow-y-auto divide-y divide-white/5">
                          {scopedWallets.map((w) => {
                            const active = w._id === selectedWalletId;
                            return (
                              <button
                                key={w._id}
                                type="button"
                                onClick={() => {
                                  setSelectedWalletId(w._id);
                                  setIsWalletDropdownOpen(false);
                                }}
                                className={`w-full flex items-center justify-between px-4 py-3 text-left text-sm transition-colors cursor-pointer ${
                                  active
                                    ? "bg-[var(--color-primary-subtle)] text-[var(--color-primary-light)]"
                                    : "text-slate-300 hover:bg-white/5"
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <WalletTypeIcon type={w.type} size="sm" />
                                  <div className="min-w-0">
                                    <p className="font-semibold truncate">{w.name}</p>
                                    <p className="text-[11px] text-slate-400 tabular-nums">
                                      {formatMoney(w.balance, w.currency)}
                                    </p>
                                  </div>
                                </div>
                                {active && (
                                  <Check className="w-4 h-4 text-[var(--color-primary-light)] shrink-0 ml-2" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {scopedWallets.length === 0 && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-200 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    No wallets found in your Savings Plan scope. Add or include a wallet in Edit
                    Plan first.
                  </span>
                </div>
              )}

              {/* Large Amount Row (Mirrors AddTransactionModal) */}
              <div className="py-1 border-b border-white/6">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 bg-[#1d1f25] border border-white/8 rounded-xl px-3 py-2 shrink-0">
                    <span className="text-xs font-bold text-white">{displayCode}</span>
                    <span className="text-[11px] text-slate-400">({symbol})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsKeypadOpen(true)}
                    className="flex-1 text-left bg-transparent text-4xl font-extrabold outline-none tracking-tight text-[var(--color-primary-light)] truncate cursor-pointer tabular-nums"
                    aria-label="Spend amount"
                  >
                    {formatDisplayAmount(rawAmount)}
                  </button>
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px]">
                  <span className="text-slate-500">
                    {tr("Tap amount to open keypad", "Ketuk jumlah untuk membuka keypad")}
                  </span>
                  <button
                    type="button"
                    onClick={() => setRawAmount(String(remainingSpendable))}
                    className="font-semibold text-sky-300 hover:underline cursor-pointer"
                  >
                    Use Full ({formatMoney(remainingSpendable, planCurrency)})
                  </button>
                </div>
              </div>

              {/* Category Row (Mirrors AddTransactionModal) */}
              <button
                type="button"
                onClick={() => {
                  setIsKeypadOpen(false);
                  setIsCategoryPickerOpen(true);
                }}
                className="w-full flex items-center justify-between py-2 border-b border-white/6 text-left group transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <CategoryIcon
                    categoryId={category}
                    subCategoryId={subCategory}
                    size="md"
                  />
                  <div className="min-w-0">
                    <p className="text-base font-medium text-white truncate">
                      {selectedCatLabel}
                    </p>
                    {hasSubCategory ? (
                      <p className="text-xs text-slate-400 truncate">
                        {translateCategoryName(getCategoryDisplayName(category), language)}
                      </p>
                    ) : (
                      <p className="text-xs text-slate-500">
                        {tr("Tap to choose category", "Ketuk untuk memilih kategori")}
                      </p>
                    )}
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-slate-500 group-hover:text-white transition-colors shrink-0" />
              </button>

              {/* Note / Description Row (Mirrors AddTransactionModal) */}
              <div className="py-2 border-b border-white/6">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#1d1f25] flex items-center justify-center text-slate-400 shrink-0">
                    <AlignLeft className="w-5 h-5" />
                  </div>
                  <input
                    type="text"
                    placeholder={tr(
                      `Write note (optional, default: ${allocationName})`,
                      `Tulis catatan (opsional)`
                    )}
                    value={note}
                    maxLength={100}
                    onFocus={() => setIsKeypadOpen(false)}
                    onChange={(e) => setNote(e.target.value)}
                    className="w-full bg-transparent text-sm text-white placeholder-slate-500 outline-none"
                  />
                  {note && (
                    <button
                      type="button"
                      onClick={() => setNote("")}
                      className="text-slate-500 hover:text-white p-1 cursor-pointer"
                      aria-label="Clear note"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Error Banner */}
              {error && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {/* Info Banner */}
              <div className="p-3 rounded-2xl bg-emerald-500/8 border border-emerald-500/20 text-[11px] text-slate-300 flex items-start gap-2.5 leading-relaxed">
                <PiggyBank className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  Deducts from{" "}
                  <strong className="text-white">
                    {selectedWallet?.name || "selected wallet"}
                  </strong>{" "}
                  and creates a flagged{" "}
                  <strong className="text-emerald-300">Savings Goal</strong> expense in{" "}
                  <strong className="text-white">{selectedCatLabel}</strong> (excluded from daily
                  budgets). You can undo this spend anytime.
                </span>
              </div>

              {scopedWallets.length > 0 && includedWalletIds.length > 0 && (
                <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
                  <Info className="w-3 h-3 shrink-0" />
                  <span>Only wallets included in this Savings Plan are shown.</span>
                </div>
              )}
            </div>

            {/* Sticky Bottom Confirm Footer (Mirrors AddTransactionModal) */}
            <div
              style={{
                marginBottom: keyboardHeight > 0 ? `${keyboardHeight}px` : undefined,
                paddingBottom: "calc(1rem + env(safe-area-inset-bottom, 0px))",
              }}
              className="px-6 pt-4 border-t border-white/8 bg-[#131418] flex items-center gap-3 transition-[margin] duration-150 ease-out shrink-0"
            >
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-3.5 rounded-full bg-white/6 hover:bg-white/10 text-slate-300 font-semibold text-sm transition-colors cursor-pointer"
              >
                {tr("Cancel", "Batal")}
              </button>
              <button
                type="button"
                disabled={submitting || scopedWallets.length === 0 || !selectedWalletId}
                onClick={handleSubmit}
                className="flex-1 py-3.5 rounded-full text-white font-bold text-sm tracking-wide shadow-lg active:scale-[0.99] transition-all disabled:opacity-45 text-center cursor-pointer"
                style={{ background: "var(--color-primary-gradient)" }}
              >
                {submitting
                  ? tr("Recording...", "Menyimpan...")
                  : tr("Confirm Spend", "Konfirmasi Pengeluaran")}
              </button>
            </div>
          </motion.div>

          {/* Floating Custom Keypad Drawer (Portaled at z-[75]/z-[80]) */}
          <CustomKeypadDrawer
            isOpen={isKeypadOpen}
            onClose={() => setIsKeypadOpen(false)}
            title={tr("Amount to Spend", "Jumlah Pengeluaran")}
            currencyCode={displayCode}
            displayValue={formatKeypadDisplay(rawAmount)}
            value={rawAmount}
            onChange={setRawAmount}
            onSubmit={handleAmountEnter}
            submitOnMathEvaluate={true}
            quickOptions="amounts"
            clearValue="0"
            overlayZIndexClass="z-[75]"
            panelZIndexClass="z-[80]"
            overlayClassName="bg-black/45"
            footer={
              <div className="px-2 pt-3 pb-5 border-t border-white/8 mt-2">
                <button
                  type="button"
                  onClick={handleAmountEnter}
                  className="w-full py-3.5 rounded-full bg-[#26282f] hover:bg-[#32353e] active:bg-[#1f2026] text-white font-bold text-sm tracking-wide transition-all shadow-md text-center cursor-pointer"
                >
                  {tr("Done", "Selesai")}
                </button>
              </div>
            }
          />

          {/* Full-screen Category Picker (Portaled at z-[90]) */}
          <CategoryPickerModal
            isOpen={isCategoryPickerOpen}
            onClose={() => setIsCategoryPickerOpen(false)}
            type="EXPENSE"
            selectedCategory={category}
            selectedSubCategory={subCategory}
            onSelect={(catId, subId) => {
              setCategory(catId);
              setSubCategory(subId);
            }}
          />
        </div>
      )}
    </AnimatePresence>
  );

  return createPortal(modalContent, document.body);
}
