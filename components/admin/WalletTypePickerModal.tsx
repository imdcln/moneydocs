"use client";

import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, Check } from "lucide-react";
import { WALLET_TYPE_OPTIONS } from "@/lib/walletTypes";
import WalletTypeIcon from "@/components/ui/WalletTypeIcon";
import { useLanguage } from "@/context/LanguageContext";
import { WALLET_TYPE_ID } from "@/lib/i18n";

interface WalletTypePickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedType: string;
  onSelect: (walletType: string) => void;
}

export default function WalletTypePickerModal({
  isOpen,
  onClose,
  selectedType,
  onSelect,
}: WalletTypePickerModalProps) {
  const { language, tr } = useLanguage();
  const handleSelect = (value: string) => {
    onSelect(value);
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ x: "100%", opacity: 0.8 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: "100%", opacity: 0.8 }}
          transition={{ type: "spring", damping: 28, stiffness: 320 }}
          className="fixed inset-0 z-[90] bg-[#0e1014] text-white flex flex-col"
        >
          {/* Top Bar */}
          <div className="flex items-center gap-3 px-4 py-3.5 border-b border-white/8 bg-[#14161b]">
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-white/5 flex items-center justify-center hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Back"
            >
              <ArrowLeft className="w-5 h-5 text-slate-300" />
            </button>
            <h2 className="text-base font-bold text-white">{tr("Select Wallet Type", "Pilih Jenis Dompet")}</h2>
          </div>

          {/* Wallet Type List */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 pb-24">
            {WALLET_TYPE_OPTIONS.map((opt) => {
              const isSelected = (selectedType || "CASH").toUpperCase() === opt.value;
              const idCopy = WALLET_TYPE_ID[opt.value];
              const displayLabel = language === "id" && idCopy ? idCopy.label : opt.label;
              const displayDesc = language === "id" && idCopy ? idCopy.description : opt.description;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleSelect(opt.value)}
                  className={`w-full bg-[#16181d] border rounded-2xl p-3.5 flex items-center justify-between shadow-sm transition-all cursor-pointer text-left ${
                    isSelected
                      ? "border-[var(--color-primary)]/50 bg-[var(--color-primary-subtle)]/20"
                      : "border-white/6 hover:bg-white/[0.03]"
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <WalletTypeIcon type={opt.value} size="lg" />
                    <div className="min-w-0">
                      <p className="text-white text-sm font-semibold">{displayLabel}</p>
                      <p className="text-slate-400 text-xs truncate">{displayDesc}</p>
                    </div>
                  </div>

                  {isSelected && (
                    <div className="w-5 h-5 rounded-full bg-[var(--color-primary)] flex items-center justify-center text-white flex-shrink-0 ml-3">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
