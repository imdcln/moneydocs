"use client";

import React from "react";
import { X, Check, Palette, Sparkles, RotateCcw, Droplets } from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { useLanguage } from "@/context/LanguageContext";
import { DEFAULT_THEME_COLOR, ThemeColorId } from "@/lib/theme";
import { THEME_COLOR_ID } from "@/lib/i18n";

interface ThemeColorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function ThemeColorModal({ isOpen, onClose }: ThemeColorModalProps) {
  const {
    colorId,
    currentColor,
    allColors,
    setColor,
    isTranslucent,
    toggleTranslucent,
    setTranslucent,
  } = useTheme();
  const { tr, language } = useLanguage();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div className="w-full max-w-md bg-[#13151b] border border-white/10 rounded-3xl p-5 sm:p-6 space-y-5 shadow-2xl relative max-h-[92vh] overflow-y-auto scrollbar-hide">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center shadow-lg transition-colors"
              style={{
                backgroundColor: currentColor.subtle,
                border: `1px solid ${currentColor.border}`,
                color: currentColor.primaryLight,
              }}
            >
              <Palette className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-white font-bold text-base tracking-tight flex items-center gap-2">
                {tr("Theme & Appearance", "Tema & Tampilan")}
                <span
                  className="w-2 h-2 rounded-full animate-pulse"
                  style={{ backgroundColor: currentColor.primary }}
                />
              </h2>
              <p className="text-slate-400 text-xs mt-0.5">
                {tr("Customize your accent palette and surface translucency", "Sesuaikan palet aksen dan transparansi permukaan")}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Translucent Modifier */}
        <div className="space-y-2">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block px-1">
            {tr("Surface Style", "Gaya Permukaan")}
          </span>
          <div
            onClick={toggleTranslucent}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                toggleTranslucent();
              }
            }}
            className="w-full p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 cursor-pointer"
            style={{
              backgroundColor: isTranslucent ? currentColor.subtle : "rgba(255, 255, 255, 0.03)",
              borderColor: isTranslucent ? currentColor.border : "rgba(255, 255, 255, 0.08)",
              boxShadow: isTranslucent ? `0 4px 20px -4px ${currentColor.glow}` : undefined,
            }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors"
                style={{
                  backgroundColor: isTranslucent ? currentColor.primary : "rgba(255, 255, 255, 0.06)",
                  color: isTranslucent ? "#ffffff" : "#94a3b8",
                }}
              >
                <Droplets className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-white text-sm font-bold tracking-tight">
                    {tr("Translucent", "Transparan")}
                  </span>
                </div>
                <p className="text-slate-400 text-xs mt-0.5 leading-snug">
                  {tr("Layer glass surfaces over a moving theme-tinted neon glow", "Lapisi permukaan kaca di atas cahaya neon bertema")}
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={isTranslucent}
              aria-label="Toggle Translucent"
              onClick={(e) => {
                e.stopPropagation();
                toggleTranslucent();
              }}
              className="relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
              style={{
                backgroundColor: isTranslucent ? currentColor.primary : "rgba(255, 255, 255, 0.14)",
              }}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-md transition-transform ${
                  isTranslucent ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>
        </div>

        {/* Color Options Grid */}
        <div className="space-y-2.5">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block px-1">
            {tr("Available Palettes", "Palet Tersedia")}
          </span>
          <div className="grid grid-cols-1 gap-2.5">
            {allColors.map((color) => {
              const isSelected = colorId === color.id;
              const localizedTheme = language === "id" ? THEME_COLOR_ID[color.id] : undefined;
              const displayName = localizedTheme?.name ?? color.name;
              const displayBadge = localizedTheme?.badge ?? color.badge;
              const displayDesc = localizedTheme?.description ?? color.description;
              return (
                <button
                  key={color.id}
                  onClick={() => setColor(color.id as ThemeColorId)}
                  className={`w-full text-left p-3.5 rounded-2xl border transition-all flex items-center justify-between group cursor-pointer ${
                    isSelected
                      ? "bg-white/8 shadow-md"
                      : "bg-[#181a22] border-white/6 hover:border-white/15 hover:bg-white/4"
                  }`}
                  style={{
                    borderColor: isSelected ? color.primary : undefined,
                    boxShadow: isSelected ? `0 4px 20px -2px ${color.glow}` : undefined,
                  }}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    {/* Color Swatch */}
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center shadow-md flex-shrink-0 transition-transform group-hover:scale-105"
                      style={{
                        backgroundColor: color.primary,
                        boxShadow: `0 0 12px ${color.glow}`,
                      }}
                    >
                      {isSelected ? (
                        <Check className="w-4 h-4 text-white stroke-[3]" />
                      ) : (
                        <span className="w-2.5 h-2.5 rounded-full bg-white/30" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-white text-sm font-bold tracking-tight">
                          {displayName}
                        </span>
                        {displayBadge && (
                          <span
                            className="text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider"
                            style={{
                              backgroundColor: color.subtle,
                              color: color.primaryLight,
                              border: `1px solid ${color.border}`,
                            }}
                          >
                            {displayBadge}
                          </span>
                        )}
                      </div>
                      <p className="text-slate-400 text-xs truncate mt-0.5">
                        {displayDesc}
                      </p>
                    </div>
                  </div>

                  {isSelected && (
                    <div
                      className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                      style={{ backgroundColor: color.primary }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Preview Box */}
        <div
          className="relative p-4 rounded-2xl border space-y-3 overflow-hidden transition-all"
          style={{
            backgroundColor: isTranslucent ? "rgba(10, 12, 18, 0.72)" : "#171920",
            borderColor: isTranslucent ? "rgba(255, 255, 255, 0.14)" : "rgba(255, 255, 255, 0.08)",
            backgroundImage: isTranslucent
              ? `radial-gradient(circle at 18% 20%, ${currentColor.glow}, transparent 60%), radial-gradient(circle at 85% 80%, ${currentColor.subtle}, transparent 55%)`
              : undefined,
          }}
        >
          <div className="flex items-center justify-between text-xs text-slate-400 font-semibold relative z-10">
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-slate-400" />
              {tr("Live Preview", "Pratinjau Langsung")}
            </span>
            <span
              className="inline-flex items-center gap-1 font-bold uppercase text-[10px] px-2 py-0.5 rounded-full"
              style={{
                backgroundColor: currentColor.subtle,
                color: currentColor.primaryLight,
              }}
            >
              {isTranslucent && <Droplets className="w-2.5 h-2.5" />}
              {currentColor.id}
            </span>
          </div>

          <div
            className={`flex items-center gap-2 flex-wrap pt-1 relative z-10 ${
              isTranslucent
                ? "p-3 rounded-xl bg-white/[0.06] border border-white/12 backdrop-blur-md"
                : ""
            }`}
          >
            <button
              type="button"
              className="px-4 py-2 rounded-xl text-white font-bold text-xs shadow-md transition-all cursor-default"
              style={{
                backgroundColor: currentColor.primary,
                boxShadow: `0 6px 18px -4px ${currentColor.glow}`,
              }}
            >
              {tr("Primary Button", "Tombol Utama")}
            </button>

            <div
              className="px-3 py-1.5 rounded-xl text-xs font-semibold"
              style={{
                backgroundColor: currentColor.subtle,
                border: `1px solid ${currentColor.border}`,
                color: currentColor.primaryLight,
              }}
            >
              {tr("Accent Pill", "Pil Aksen")}
            </div>

            <span
              className="text-xs font-bold"
              style={{ color: currentColor.primaryLight }}
            >
              {tr("Highlighted Text", "Teks Sorotan")}
            </span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center gap-2 pt-1">
          {(colorId !== DEFAULT_THEME_COLOR || isTranslucent) && (
            <button
              onClick={() => {
                setColor(DEFAULT_THEME_COLOR);
                setTranslucent(false);
              }}
              className="flex items-center justify-center gap-1.5 px-4 py-3 rounded-2xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {tr("Reset to Default", "Atur Ulang ke Default")}
            </button>
          )}

          <button
            onClick={onClose}
            className="flex-1 py-3 rounded-2xl text-white font-bold text-xs tracking-wide transition-all shadow-lg active:scale-98 cursor-pointer"
            style={{
              backgroundColor: currentColor.primary,
              boxShadow: `0 8px 20px -4px ${currentColor.glow}`,
            }}
          >
            {tr("Apply & Done", "Terapkan & Selesai")}
          </button>
        </div>
      </div>
    </div>
  );
}
