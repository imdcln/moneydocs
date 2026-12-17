"use client";

import { useState, useEffect } from "react";
import { X, ArrowRightLeft, CheckCircle2, Info } from "lucide-react";
import { formatMoney, getCurrencyDisplayCode } from "@/lib/currency";
import WalletTypeIcon from "@/components/ui/WalletTypeIcon";
import type { WalletOption } from "./SavingsPlanTypes";
import { useLanguage } from "@/context/LanguageContext";

interface TransferToWalletModalProps {
  isOpen: boolean;
  onClose: () => void;
  wallets: WalletOption[];
  planCurrency: string;
  targetLabel: string;
  amount: number;
  allocationId?: string;
  includedWalletIds?: string[];
  onExcludeWallet?: (walletId: string) => Promise<void>;
  onSuccess: () => void;
}

export default function TransferToWalletModal({
  isOpen,
  onClose,
  wallets,
  planCurrency,
  targetLabel,
  amount,
  allocationId,
  includedWalletIds = [],
  onExcludeWallet,
  onSuccess,
}: TransferToWalletModalProps) {
  const { tr } = useLanguage();
  const [selectedWalletId, setSelectedWalletId] = useState<string>("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [excluding, setExcluding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const defaultWallet = wallets.find((w) => w.isDefault) || wallets[0];
      setSelectedWalletId(defaultWallet?._id || "");
      setNote(
        tr(
          `Savings Plan goal reached: ${targetLabel}`,
          `Target Rencana Tabungan tercapai: ${targetLabel}`
        )
      );
      setError(null);
    }
  }, [isOpen, wallets, targetLabel]);

  if (!isOpen) return null;

  const selectedWallet = wallets.find((w) => w._id === selectedWalletId);
  const isSelectedWalletInScope =
    Boolean(selectedWallet) &&
    (includedWalletIds.length === 0 || includedWalletIds.includes(selectedWalletId));

  const handleExcludeSelected = async () => {
    if (!onExcludeWallet || !selectedWalletId) return;
    setExcluding(true);
    try {
      await onExcludeWallet(selectedWalletId);
    } finally {
      setExcluding(false);
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWalletId) {
      setError(tr("Please select a destination wallet.", "Silakan pilih dompet tujuan."));
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/finance/savings-plan/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          walletId: selectedWalletId,
          allocationId,
          note: note.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || tr("Failed to transfer to wallet.", "Gagal mentransfer ke dompet."));
        return;
      }
      onSuccess();
      onClose();
    } catch {
      setError(tr("Network error while transferring to wallet.", "Kesalahan jaringan saat mentransfer ke dompet."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="transfer-wallet-modal-title"
    >
      <div className="w-full sm:max-w-md bg-[#141519] border border-white/10 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl animate-slide-up sm:animate-fade-in">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <ArrowRightLeft className="w-4 h-4" />
            </div>
            <div>
              <h2 id="transfer-wallet-modal-title" className="text-white font-bold text-base">
                {tr("Transfer to Wallet", "Transfer ke Dompet")}
              </h2>
              <p className="text-xs text-slate-400">{tr("Move reached goal into an existing wallet", "Pindahkan target tercapai ke dompet yang ada")}</p>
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

        {/* Summary Pill */}
        <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 mb-4 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-1.5 text-emerald-400 text-xs font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{tr("Target Reached", "Target Tercapai")}</span>
            </div>
            <p className="text-white font-bold text-sm mt-0.5">{targetLabel}</p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-slate-400">{tr("Amount", "Jumlah")}</p>
            <p className="text-emerald-300 font-extrabold text-base">
              {formatMoney(amount, planCurrency)}
            </p>
          </div>
        </div>

        <form onSubmit={handleTransfer} className="space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-red-300 text-xs">
              {error}
            </div>
          )}

          {wallets.length === 0 ? (
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 text-center text-xs text-slate-400">
              {tr(
                "No wallets found. Create a wallet first from the Wallets page to use this optional transfer.",
                "Tidak ada dompet ditemukan. Buat dompet terlebih dahulu di halaman Dompet untuk menggunakan transfer opsional ini."
              )}
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  {tr("Select Destination Wallet", "Pilih Dompet Tujuan")}
                </label>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {wallets.map((w) => {
                    const active = w._id === selectedWalletId;
                    return (
                      <button
                        key={w._id}
                        type="button"
                        onClick={() => setSelectedWalletId(w._id)}
                        className={`w-full flex items-center justify-between p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? "bg-emerald-500/10 border-emerald-500/40 text-white"
                            : "bg-white/5 border-white/10 text-slate-300 hover:bg-white/8"
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <WalletTypeIcon type={w.type} size="sm" />
                          <div>
                            <p className="text-sm font-semibold">{w.name}</p>
                            <p className="text-[11px] text-slate-400">
                              {getCurrencyDisplayCode(w.currency)} • {tr("Current:", "Saat ini:")}{" "}
                              {formatMoney(w.balance, w.currency)}
                            </p>
                          </div>
                        </div>
                        {active && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {selectedWallet && isSelectedWalletInScope && (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-100/90 space-y-2">
                  <div className="flex items-start gap-2">
                    <Info className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                    <span>
                      {tr(
                        `${selectedWallet.name} is currently included in your Savings Plan scope. You can still transfer here, or exclude it from your plan scope to keep these funds separate.`,
                        `${selectedWallet.name} saat ini termasuk dalam cakupan Rencana Tabungan Anda. Anda tetap dapat mentransfer ke sini, atau mengecualikannya agar dana terpisah.`
                      )}
                    </span>
                  </div>
                  {onExcludeWallet && (
                    <button
                      type="button"
                      disabled={excluding}
                      onClick={handleExcludeSelected}
                      className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-semibold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {excluding ? tr("Excluding...", "Mengecualikan...") : tr(`Exclude "${selectedWallet.name}" from Plan`, `Kecualikan "${selectedWallet.name}" dari Rencana`)}
                    </button>
                  )}
                </div>
              )}

              {selectedWallet && selectedWallet.currency !== planCurrency && (
                <div className="p-2.5 rounded-xl bg-sky-500/10 border border-sky-500/20 text-[11px] text-sky-300 flex items-start gap-2">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    {tr(
                      `Amount will be automatically converted from ${getCurrencyDisplayCode(planCurrency)} to ${getCurrencyDisplayCode(selectedWallet.currency)} at current exchange rates.`,
                      `Jumlah akan dikonversi otomatis dari ${getCurrencyDisplayCode(planCurrency)} ke ${getCurrencyDisplayCode(selectedWallet.currency)} sesuai kurs saat ini.`
                    )}
                  </span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  {tr("Note (optional)", "Catatan (opsional)")}
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={200}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-xs focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="p-3 rounded-xl bg-white/4 border border-white/8 text-[11px] text-slate-400 flex items-start gap-2">
                <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                <span>
                  {tr(
                    "This updates your selected wallet's balance directly without adding an income or expense transaction, keeping your period totals and budgets accurate.",
                    "Ini memperbarui saldo dompet pilihan Anda secara langsung tanpa menambah transaksi pemasukan atau pengeluaran, menjaga total periode dan anggaran tetap akurat."
                  )}
                </span>
              </div>
            </>
          )}

          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-sm font-semibold transition-colors cursor-pointer"
            >
              {tr("Cancel", "Batal")}
            </button>
            {wallets.length > 0 && (
              <button
                type="submit"
                disabled={submitting || !selectedWalletId}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold shadow-lg transition-all cursor-pointer disabled:opacity-50"
              >
                {submitting ? tr("Transferring...", "Mentransfer...") : tr("Confirm Transfer", "Konfirmasi Transfer")}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
