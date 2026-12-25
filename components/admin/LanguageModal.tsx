"use client";

import { motion, AnimatePresence } from "framer-motion";
import { Check, Languages, X } from "lucide-react";
import { AppLanguage, SUPPORTED_LANGUAGES } from "@/lib/i18n";
import CurrencyFlag from "@/components/admin/CurrencyFlag";
import { useLanguage } from "@/context/LanguageContext";
import { useTheme } from "@/context/ThemeContext";

interface LanguageModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function LanguageModal({ isOpen, onClose }: LanguageModalProps) {
  const { language, setLanguage, t } = useLanguage();
  const { currentColor } = useTheme();

  const handleSelect = async (code: AppLanguage) => {
    await setLanguage(code);
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
          />

          {/* Modal Box */}
          <motion.div
            initial={{ scale: 0.95, opacity: 0, y: 15 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 15 }}
            transition={{ type: "spring", damping: 25, stiffness: 300 }}
            className="relative w-full max-w-md bg-[#16171b] border border-white/10 rounded-3xl p-6 shadow-2xl overflow-hidden flex flex-col z-10"
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-4">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-10 h-10 rounded-2xl flex items-center justify-center"
                  style={{
                    backgroundColor: currentColor.subtle,
                    border: `1px solid ${currentColor.border}`,
                    color: currentColor.primaryLight,
                  }}
                >
                  <Languages className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-white font-bold text-lg">{t.languageModal.title}</h3>
                  <p className="text-slate-400 text-xs">{t.languageModal.subtitle}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center hover:bg-white/10 text-slate-400 transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Language Options (English & Bahasa Indonesia only) */}
            <div className="space-y-2.5">
              {SUPPORTED_LANGUAGES.map((item) => {
                const isSelected = language === item.code;
                const subLabel =
                  item.code === "en"
                    ? t.languageModal.englishSub
                    : t.languageModal.indonesianSub;

                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => handleSelect(item.code)}
                    className="w-full flex items-center justify-between p-4 rounded-2xl border transition-all text-left cursor-pointer"
                    style={{
                      backgroundColor: isSelected
                        ? currentColor.subtle
                        : "rgba(255, 255, 255, 0.03)",
                      borderColor: isSelected
                        ? currentColor.border
                        : "rgba(255, 255, 255, 0.08)",
                      boxShadow: isSelected
                        ? `0 4px 20px -4px ${currentColor.glow}`
                        : undefined,
                    }}
                  >
                    <div className="flex items-center gap-3.5">
                      <CurrencyFlag flag={item.flag} code={item.code} className="text-2xl" />
                      <div>
                        <p className="text-white font-semibold text-sm">{item.nativeName}</p>
                        <p className="text-slate-400 text-xs mt-0.5">{subLabel}</p>
                      </div>
                    </div>

                    {isSelected && (
                      <div
                        className="w-6 h-6 rounded-full flex items-center justify-center text-white"
                        style={{ backgroundColor: currentColor.primary }}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Footer */}
            <div className="pt-4 mt-2">
              <button
                type="button"
                onClick={onClose}
                className="w-full py-3 rounded-2xl bg-white/6 hover:bg-white/10 text-slate-200 text-sm font-semibold transition-colors cursor-pointer"
              >
                {t.languageModal.done}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
