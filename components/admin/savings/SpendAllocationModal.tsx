"use client";

import { useState, useEffect } from "react";
import { X, ShoppingBag, CheckCircle2, Info } from "lucide-react";
import { formatMoney, getCurrencyDisplayCode } from "@/lib/currency";
import WalletTypeIcon from "@/components/ui/WalletTypeIcon";
import type { WalletOption } from "./SavingsPlanTypes";

interface SpendAllocationModalProps {
  isOpen: boolean;
  onClose: () => void;
  wallets: WalletOption[];
  planCurrency: string;
  allocationId: string;
  allocationName: string;
  remainingSpendable: number;
  onSuccess: (savingsNotice?: string) => void;
}

export default function SpendAllocationModal({
  isOpen,
  onClose,
  wallets,
  planCurrency,
  allocationId,
  allocationName,
  remainingSpendable,
  onSuccess,
}: SpendAllocationModalProps) {
  const [amount, setAmount] = useState(String(remainingSpendable));
  const [selectedWalletId, setSelectedWalletId] = useState<string>("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setAmount(String(remainingSpendable));
      setSelectedWalletId("");
      setNote(`Redeemed from ${allocationName}`);
      setError(null);
    }
  }, [isOpen, remainingSpendable, allocationName]);

  if (!isOpen) return null;

  const displayCode = getCurrencyDisplayCode(planCurrency);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError("Please enter an amount greater than 0.");
      return;
    }
    if (parsed > remainingSpendable) {
      setError(`Amount cannot exceed remaining ${formatMoney(remainingSpendable, planCurrency)}.`);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/finance/savings-plan/spend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allocationId,
          amount: parsed,
          walletId: selectedWalletId || undefined,
          note: note.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to record allocation spending.");
        return;
      }
      onSuccess(json.savingsNotice);
      onClose();
    } catch {
      setError("Network error while recording allocation spending.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="spend-alloc-modal-title"
    >
      <div className="w-full sm:max-w-md bg-[#141519] border border-white/10 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl animate-slide-up sm:animate-fade-in">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-300">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div>
              <h2 id="spend-alloc-modal-title" className="text-white font-bold text-base">
                Spend From Goal
              </h2>
              <p className="text-xs text-slate-400">Redeem part or all of {allocationName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 rounded-2xl bg-white/4 border border-white/8 mb-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-400">Available to Spend</p>
            <p className="text-white font-bold text-sm mt-0.5">{allocationName}</p>
          </div>
          <p className="text-sky-300 font-extrabold text-base">
            {formatMoney(remainingSpendable, planCurrency)}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-200 text-xs">
              {error}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-300">
                Amount to Spend ({displayCode})
              </label>
              <button
                type="button"
                onClick={() => setAmount(String(remainingSpendable))}
                className="text-[11px] font-semibold text-sky-300 hover:underline cursor-pointer"
              >
                Use Full ({formatMoney(remainingSpendable, planCurrency)})
              </button>
            </div>
            <input
              type="number"
              min="1"
              max={remainingSpendable}
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-sm font-bold focus:outline-none focus:border-sky-400"
            />
          </div>

          {wallets.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Deduct From Wallet (Optional)
              </label>
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                <button
                  type="button"
                  onClick={() => setSelectedWalletId("")}
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                    selectedWalletId === ""
                      ? "bg-sky-500/10 border-sky-500/40 text-white"
                      : "bg-white/4 border-white/8 text-slate-300 hover:bg-white/8"
                  }`}
                >
                  <span>Virtual redemption only (no wallet balance change)</span>
                  {selectedWalletId === "" && <CheckCircle2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                </button>
                {wallets.map((w) => {
                  const active = w._id === selectedWalletId;
                  return (
                    <button
                      key={w._id}
                      type="button"
                      onClick={() => setSelectedWalletId(w._id)}
                      className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                        active
                          ? "bg-sky-500/10 border-sky-500/40 text-white"
                          : "bg-white/4 border-white/8 text-slate-300 hover:bg-white/8"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <WalletTypeIcon type={w.type} size="sm" />
                        <span className="truncate font-semibold">{w.name}</span>
                      </div>
                      <span className="text-[11px] text-slate-400 shrink-0">
                        {formatMoney(w.balance, w.currency)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Note (optional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={100}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-xs focus:outline-none focus:border-sky-400"
            />
          </div>

          <div className="p-3 rounded-xl bg-white/4 border border-white/8 text-[11px] text-slate-400 flex items-start gap-2">
            <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
            <span>
              Deducts only from this allocation&apos;s remaining balance without resetting its target
              or penalizing your upcoming goals.
            </span>
          </div>

          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-sm font-semibold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-bold shadow-lg transition-all cursor-pointer disabled:opacity-50"
            >
              {submitting ? "Recording..." : "Confirm Spend"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
