"use client";

import { useLanguage } from "@/context/LanguageContext";
import { translateLoadingText } from "@/lib/i18n";

interface PageLoadingProps {
  title?: string;
  subtitle?: string;
  fullScreen?: boolean;
  className?: string;
}

const CASHFLOW_TICKS = [
  { heightClass: "h-3", delay: "0ms", accent: false },
  { heightClass: "h-5", delay: "100ms", accent: true },
  { heightClass: "h-7", delay: "200ms", accent: true },
  { heightClass: "h-4", delay: "300ms", accent: false },
  { heightClass: "h-8", delay: "400ms", accent: true },
  { heightClass: "h-5.5", delay: "500ms", accent: false },
  { heightClass: "h-3.5", delay: "600ms", accent: true },
] as const;

export default function PageLoading({
  title = "Preparing workspace",
  subtitle = "Syncing ledger state",
  fullScreen = false,
  className = "",
}: PageLoadingProps) {
  const { language } = useLanguage();
  const displayTitle = translateLoadingText(title, language) ?? title;
  const displaySubtitle = translateLoadingText(subtitle, language);

  const containerClasses = fullScreen
    ? `fixed inset-0 z-[80] bg-slate-50 dark:bg-[#0c0d10] flex items-center justify-center px-4 sm:px-6 overflow-x-hidden ${className}`
    : `min-h-[70vh] w-full max-w-full flex items-center justify-center px-4 sm:px-6 py-12 overflow-x-hidden ${className}`;

  return (
    <div
      role="status"
      aria-live="polite"
      className={containerClasses}
      data-testid={fullScreen ? "page-loading-fullscreen" : "page-loading-inline"}
    >
      <style>{`
        @keyframes md-cashflow-tick {
          0%, 100% {
            transform: scaleY(0.45);
            opacity: 0.45;
          }
          50% {
            transform: scaleY(1);
            opacity: 1;
          }
        }
        @media (prefers-reduced-motion: no-preference) {
          .md-cashflow-bar {
            transform-origin: bottom center;
            animation: md-cashflow-tick 1.25s cubic-bezier(0.4, 0, 0.2, 1) infinite;
          }
        }
      `}</style>

      <div className="w-full max-w-[260px] sm:max-w-xs flex flex-col items-center justify-center text-center gap-4">
        {/* Open-air cashflow ledger ticks on a hairline axis (decorative, no card) */}
        <div aria-hidden="true" className="flex flex-col items-center gap-1.5">
          <div className="flex items-end justify-center gap-2 h-9 px-2">
            {CASHFLOW_TICKS.map((tick, index) => (
              <span
                key={index}
                className={`md-cashflow-bar w-1.5 rounded-t-full ${tick.heightClass} ${
                  tick.accent ? "opacity-95" : "bg-slate-400/40 dark:bg-slate-500/45"
                }`}
                style={
                  tick.accent
                    ? {
                        backgroundColor:
                          index === 4
                            ? "var(--color-primary-light, #34d399)"
                            : "var(--color-primary, #10b981)",
                        animationDelay: tick.delay,
                      }
                    : {
                        animationDelay: tick.delay,
                      }
                }
              />
            ))}
          </div>
          <div className="w-28 sm:w-32 h-px bg-slate-900/15 dark:bg-white/15 rounded-full" />
        </div>

        {/* Minimal status copy */}
        <div className="space-y-1 max-w-full">
          <p className="font-heading text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {displayTitle}
          </p>
          {displaySubtitle && (
            <p className="text-xs font-medium leading-relaxed text-slate-500 dark:text-slate-400">
              {displaySubtitle}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
