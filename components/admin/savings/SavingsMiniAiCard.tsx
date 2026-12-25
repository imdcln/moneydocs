"use client";

import { useMemo, useState } from "react";
import {
  CalendarCheck2,
  TrendingUp,
  TrendingDown,
  MessageSquare,
  RotateCcw,
  Target,
} from "lucide-react";
import { formatMoney } from "@/lib/currency";
import { useLanguage } from "@/context/LanguageContext";
import { buildSavingsCoachReport, type SavingsCoachTone } from "@/lib/savingsCoach";
import type {
  BudgetComparisonData,
  SavingsPlanConfig,
  SavingsPlanPeriodInfo,
} from "./SavingsPlanTypes";
import type { SavingsSurplusEvaluation } from "@/lib/savingsPlanUtils";

interface SavingsMiniAiCardProps {
  plan: SavingsPlanConfig;
  period: SavingsPlanPeriodInfo;
  evaluation: SavingsSurplusEvaluation;
  budgetComparison: BudgetComparisonData;
}

const TONE_BADGE_STYLES: Record<SavingsCoachTone, string> = {
  success: "bg-emerald-500/15 border-emerald-500/30 text-emerald-300",
  info: "bg-sky-500/15 border-sky-500/30 text-sky-300",
  warning: "bg-amber-500/15 border-amber-500/30 text-amber-300",
  danger: "bg-rose-500/15 border-rose-500/30 text-rose-300",
  neutral: "bg-slate-500/15 border-slate-500/30 text-slate-300",
};

const TONE_ACCENT_STYLES: Record<SavingsCoachTone, string> = {
  success: "border-emerald-500/20",
  info: "border-sky-500/20",
  warning: "border-amber-500/20",
  danger: "border-rose-500/25",
  neutral: "border-white/10",
};

export function DocAvatar({
  tone = "info",
  className = "w-10 h-10 rounded-2xl",
  svgClassName = "w-6 h-6",
}: {
  tone?: SavingsCoachTone;
  className?: string;
  svgClassName?: string;
}) {
  const isHappy = tone === "success" || tone === "info";
  const isConcerned = tone === "danger";

  return (
    <div
      className={`${className} flex items-center justify-center shrink-0 relative`}
      style={{
        backgroundColor: "var(--color-primary-subtle)",
        color: "var(--color-primary-light)",
        border: "1px solid var(--color-primary-border)",
      }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 36 36"
        className={svgClassName}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Head */}
        <circle
          cx="18"
          cy="18"
          r="13"
          stroke="currentColor"
          strokeWidth="2.1"
          fill="currentColor"
          fillOpacity="0.1"
        />
        {/* Glasses */}
        <rect
          x="8.5"
          y="13"
          width="7.5"
          height="5.5"
          rx="2.2"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <rect
          x="20"
          y="13"
          width="7.5"
          height="5.5"
          rx="2.2"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <path d="M16 15.5H20" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        {/* Eyes inside glasses */}
        <circle cx="12.25" cy="15.75" r="1.1" fill="currentColor" />
        <circle cx="23.75" cy="15.75" r="1.1" fill="currentColor" />
        {/* Expression */}
        {isHappy ? (
          <path
            d="M13.5 22.5C14.7 24.3 21.3 24.3 22.5 22.5"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        ) : isConcerned ? (
          <path
            d="M14 23.8C15.5 22.3 20.5 22.3 22 23.8"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        ) : (
          <path
            d="M14 23H22"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        )}
      </svg>
    </div>
  );
}

export default function SavingsMiniAiCard({
  plan,
  period,
  evaluation,
  budgetComparison,
}: SavingsMiniAiCardProps) {
  const { language, tr } = useLanguage();
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const currency = plan.currency || "TWD";

  const report = useMemo(
    () =>
      buildSavingsCoachReport({
        plan,
        period,
        evaluation,
        budgetComparison,
        language,
      }),
    [plan, period, evaluation, budgetComparison, language]
  );

  const { paceMetrics, presetReplies } = report;
  const activePreset = presetReplies.find((p) => p.id === activePresetId) || null;
  const isAhead = paceMetrics.paceDiff >= 0;

  return (
    <div
      className={`money-card w-full p-4 sm:p-5 bg-[#141519] border ${TONE_ACCENT_STYLES[report.tone]} rounded-3xl space-y-3.5`}
    >
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <DocAvatar tone={report.tone} />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h3 className="text-white font-bold text-sm tracking-tight">Doc</h3>
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-white/6 text-slate-300">
                {tr("Savings Guide", "Panduan Tabungan")}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {tr(
                `Day ${paceMetrics.daysElapsed} of ${paceMetrics.totalDays}`,
                `Hari ${paceMetrics.daysElapsed} dari ${paceMetrics.totalDays}`
              )}
            </p>
          </div>
        </div>

        <span
          className={`px-2.5 py-1 rounded-full border text-[10px] font-bold shrink-0 ${TONE_BADGE_STYLES[report.tone]}`}
        >
          {report.badge}
        </span>
      </div>

      {/* ── Today's Expected Savings (2-col) + Full-Width Pace Row ─────────── */}
      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-2.5">
          <div className="p-3 rounded-2xl bg-white/4 border border-white/6">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
              <CalendarCheck2 className="w-3.5 h-3.5 shrink-0 text-slate-400" />
              <span>{tr("Should've Saved", "Seharusnya Tersimpan")}</span>
            </div>
            <p className="text-base font-extrabold text-white mt-1 break-words">
              {formatMoney(paceMetrics.expectedSavedToday, currency)}
            </p>
            <p className="text-[10px] text-slate-500 mt-0.5">{tr("By today", "Hingga hari ini")}</p>
          </div>

          <div className="p-3 rounded-2xl bg-white/4 border border-white/6">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
              <Target className="w-3.5 h-3.5 shrink-0 text-slate-400" />
              <span>{tr("Daily Target", "Target Harian")}</span>
            </div>
            <p className="text-base font-extrabold text-white mt-1 break-words">
              {formatMoney(paceMetrics.dailyTarget, currency)}
            </p>
            <p className="text-[10px] text-slate-500 mt-0.5">{tr("Per day", "Per hari")}</p>
          </div>
        </div>

        <div className="px-3.5 py-2.5 rounded-2xl bg-white/4 border border-white/6 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            {isAhead ? (
              <TrendingUp className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <TrendingDown className="w-4 h-4 text-amber-300 shrink-0" />
            )}
            <span className="text-xs font-semibold text-slate-300">{tr("Today's Pace", "Laju Hari Ini")}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span
              className={`text-sm font-extrabold ${
                isAhead ? "text-emerald-400" : "text-amber-300"
              }`}
            >
              {isAhead ? "+" : "-"}
              {formatMoney(Math.abs(paceMetrics.paceDiff), currency)}
            </span>
            <span className="text-[10px] font-semibold text-slate-400">
              {isAhead ? tr("ahead", "lebih cepat") : tr("behind", "tertinggal")}
            </span>
          </div>
        </div>
      </div>

      {/* ── AI Chat / Recommendations Body ─────────────────────────────────── */}
      {activePreset ? (
        <div className="space-y-2.5">
          {/* User Preset Question Bubble */}
          <div className="flex justify-end">
            <div
              className="max-w-[88%] px-3.5 py-2 rounded-2xl rounded-tr-sm text-xs font-semibold text-white"
              style={{
                backgroundColor: "var(--color-primary-subtle)",
                border: "1px solid var(--color-primary-border)",
              }}
            >
              {activePreset.question}
            </div>
          </div>

          {/* Doc Reply Bubble */}
          <div className="p-3.5 rounded-2xl rounded-tl-sm bg-white/5 border border-white/8 space-y-2">
            <p className="text-xs text-slate-200 leading-relaxed">{activePreset.answer}</p>
            {activePreset.tips && activePreset.tips.length > 0 && (
              <ul className="space-y-1 pt-1.5 border-t border-white/6">
                {activePreset.tips.map((tip, i) => (
                  <li key={i} className="text-[11px] text-slate-300 flex items-start gap-1.5">
                    <span className="text-[var(--color-primary-light)] font-bold">•</span>
                    <span className="leading-relaxed">{tip}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : (
        <div className="p-3.5 rounded-2xl bg-white/4 border border-white/8 space-y-2.5">
          <div className="space-y-1">
            <p className="text-xs font-bold text-white leading-snug">{report.headline}</p>
            <p className="text-[11px] text-slate-300 leading-relaxed">{report.dailyBrief}</p>
          </div>

          <div className="pt-2 border-t border-white/6 space-y-1.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {tr("Recommendations", "Rekomendasi")}
            </p>
            <ul className="space-y-1.5">
              {report.recommendations.map((rec, idx) => (
                <li key={idx} className="text-[11px] text-slate-200 flex items-start gap-2">
                  <span className="w-4 h-4 rounded-full bg-white/8 text-[10px] font-bold text-slate-300 flex items-center justify-center shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <span className="leading-relaxed">{rec}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* ── Preset Chat Prompt Chips ───────────────────────────────────────── */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold text-slate-400 flex items-center gap-1">
            <MessageSquare className="w-3 h-3" />
            {tr("Ask Doc", "Tanya Doc")}
          </span>
          {activePreset && (
            <button
              type="button"
              onClick={() => setActivePresetId(null)}
              className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{tr("Summary", "Ringkasan")}</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {presetReplies.map((preset) => {
            const selected = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => setActivePresetId(selected ? null : preset.id)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold transition-all cursor-pointer border ${
                  selected
                    ? "text-white"
                    : "bg-white/4 hover:bg-white/8 border-white/8 text-slate-300 hover:text-white"
                }`}
                style={
                  selected
                    ? {
                        backgroundColor: "var(--color-primary-subtle)",
                        borderColor: "var(--color-primary-border)",
                        color: "var(--color-primary-light)",
                      }
                    : undefined
                }
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
