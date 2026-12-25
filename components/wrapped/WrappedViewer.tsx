"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  Download,
  Flame,
  HandCoins,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Store,
  TrendingDown,
  TrendingUp,
  Volume2,
  VolumeX,
} from "lucide-react";
import CategoryIcon from "@/components/ui/CategoryIcon";
import { formatMoney, getCurrencyDisplayCode } from "@/lib/currency";
import {
  downloadWrappedRecapPng,
  translateWrappedCategory,
  translateWrappedPersonaTagline,
  WRAPPED_DAY_FULL_ID,
  WRAPPED_DAY_SHORT_ID,
  WRAPPED_MONTH_FULL_ID,
  WRAPPED_MONTH_SHORT_ID,
} from "@/lib/wrappedExport";
import { useTheme } from "@/context/ThemeContext";
import { useLanguage } from "@/context/LanguageContext";
import { markWrappedSeen } from "@/components/wrapped/WrappedAutoLaunch";
import type { WrappedData } from "@/lib/wrappedData";

interface WrappedViewerProps {
  data: WrappedData;
  isPublicWindow: boolean;
  userEmail: string;
  userName: string;
}

const WRAPPED_BGM_SRC = "/assets/audio/wrapped-bgm.mp3";
const WRAPPED_BGM_TARGET_VOLUME = 0.32;
const TOTAL_SLIDES = 8;

// Tailored auto-advance duration (ms) based on reading density per slide.
// Final slide (index 7) stops automatically so the user can view/download.
const SLIDE_DURATIONS: Array<number | null> = [
  5500, // Intro
  7000, // Activity & Monthly Rhythm
  7500, // Cash Flow
  8000, // Top 3 Categories
  7500, // Habits & Splurges
  7000, // Weekly Pattern
  7000, // Receivables
  null, // Final Recap (no auto-next)
];

const SPARKLE_PARTICLES = [
  { left: "14%", top: "24%", size: 6, delay: "0s", dur: "4.4s", drift: "10px" },
  { left: "82%", top: "28%", size: 5, delay: "0.9s", dur: "3.9s", drift: "-12px" },
  { left: "26%", top: "68%", size: 4, delay: "1.6s", dur: "4.8s", drift: "14px" },
  { left: "74%", top: "72%", size: 6, delay: "0.4s", dur: "4.1s", drift: "-8px" },
  { left: "52%", top: "18%", size: 4, delay: "2.1s", dur: "5.1s", drift: "8px" },
  { left: "88%", top: "54%", size: 5, delay: "1.2s", dur: "4.6s", drift: "-14px" },
] as const;

function formatSignedMoney(amount: number, currency: string): string {
  const abs = Math.abs(amount);
  const formatted = formatMoney(abs, currency);
  return amount < 0 ? `-${formatted}` : formatted;
}

function formatCompactMoney(amount: number, currency: string): string {
  const abs = Math.abs(amount);
  const displayCode = getCurrencyDisplayCode(currency);
  const prefix =
    displayCode === "NTD"
      ? "NT$"
      : displayCode === "IDR"
      ? "Rp"
      : displayCode === "USD" ||
        displayCode === "SGD" ||
        displayCode === "AUD" ||
        displayCode === "CAD"
      ? "$"
      : displayCode === "JPY" || displayCode === "CNY"
      ? "¥"
      : displayCode === "EUR"
      ? "€"
      : displayCode === "GBP"
      ? "£"
      : displayCode;

  const sign = amount < 0 ? "-" : "";

  if (abs >= 1_000_000_000) {
    return `${sign}${prefix} ${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}B`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${prefix} ${(abs / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (abs >= 10_000) {
    return `${sign}${prefix} ${(abs / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return formatSignedMoney(amount, currency);
}

function getSlideGlow(index: number, themePrimary: string, themeLight: string): string {
  const palettes = [
    "radial-gradient(circle at 22% 16%, rgba(16, 185, 129, 0.34), transparent 56%), radial-gradient(circle at 82% 84%, rgba(56, 189, 248, 0.28), transparent 56%)",
    "radial-gradient(circle at 80% 18%, rgba(56, 189, 248, 0.34), transparent 56%), radial-gradient(circle at 18% 82%, rgba(99, 102, 241, 0.24), transparent 56%)",
    "radial-gradient(circle at 24% 18%, rgba(16, 185, 129, 0.28), transparent 55%), radial-gradient(circle at 80% 80%, rgba(244, 63, 94, 0.24), transparent 56%)",
    "radial-gradient(circle at 76% 16%, rgba(249, 115, 22, 0.28), transparent 54%), radial-gradient(circle at 20% 84%, rgba(168, 85, 247, 0.26), transparent 56%)",
    "radial-gradient(circle at 18% 22%, rgba(245, 158, 11, 0.28), transparent 56%), radial-gradient(circle at 82% 76%, rgba(244, 63, 94, 0.26), transparent 56%)",
    "radial-gradient(circle at 82% 20%, rgba(139, 92, 246, 0.32), transparent 56%), radial-gradient(circle at 20% 80%, rgba(6, 182, 212, 0.24), transparent 56%)",
    "radial-gradient(circle at 20% 20%, rgba(6, 182, 212, 0.32), transparent 56%), radial-gradient(circle at 80% 80%, rgba(16, 185, 129, 0.28), transparent 56%)",
    `radial-gradient(circle at 22% 16%, ${themePrimary}55, transparent 58%), radial-gradient(circle at 82% 84%, ${themeLight}40, transparent 56%)`,
  ];
  return palettes[index % palettes.length];
}

function useCountUp(target: number, triggerKey: string, duration = 700): number {
  const [value, setValue] = useState(target);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      const raf = requestAnimationFrame(() => setValue(target));
      return () => cancelAnimationFrame(raf);
    }

    let rafId = 0;
    const start = performance.now();

    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(target * eased);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setValue(target);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target, triggerKey, duration]);

  return value;
}

const SURFACE = {
  backdrop: "bg-[#050608]",
  frame: "bg-[#0c0e13] text-slate-100 sm:border-white/14",
  glassCard:
    "bg-white/[0.06] backdrop-blur-xl border border-white/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_16px_38px_-18px_rgba(0,0,0,0.75)]",
  softPill: "bg-white/[0.08] border border-white/[0.12] text-slate-200",
  mutedText: "text-slate-300",
  subtleText: "text-slate-400",
  headingText: "text-white",
  barTrack: "bg-white/10",
  progressTrack: "bg-white/18",
  progressFill: "bg-white",
  iconBtn:
    "bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] text-white",
  chartInactive: "bg-white/16",
  summaryCard:
    "bg-[#12151d]/92 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_28px_64px_-22px_rgba(0,0,0,0.85)]",
  divider: "border-white/10",
  logoBorder: "border-white/15",
} as const;

export default function WrappedViewer({
  data,
  isPublicWindow,
  userEmail,
  userName,
}: WrappedViewerProps) {
  const { currentColor } = useTheme();
  const { language, tr } = useLanguage();
  const isId = language === "id";
  const [slideIndex, setSlideIndex] = useState(0);
  const [direction, setDirection] = useState<"next" | "prev">("next");
  const [isPaused, setIsPaused] = useState(false);
  const [isHolding, setIsHolding] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadState, setDownloadState] = useState<"idle" | "done" | "error">("idle");
  const [audioAvailable, setAudioAvailable] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [audioPlaying, setAudioPlaying] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fadeTimerRef = useRef<number | null>(null);
  const userToggledMuteRef = useRef(false);
  const dragStartY = useRef<number | null>(null);
  const dragStartX = useRef<number | null>(null);
  const dragStartScrollTopRef = useRef(0);
  const dragHasOverflowRef = useRef(false);
  const slideScrollRef = useRef<HTMLDivElement | null>(null);
  const autoTimerRef = useRef<number | null>(null);
  const remainingMsRef = useRef<number>(SLIDE_DURATIONS[0] ?? 5500);
  const startedAtRef = useRef<number>(0);
  const lastSlideKeyRef = useRef<string>("");

  const currencyCode = getCurrencyDisplayCode(data.currency);
  const firstName = (userName || "Friend").trim().split(/\s+/)[0] || "Friend";
  const currentDuration = SLIDE_DURATIONS[slideIndex];
  const isFinalSlide = slideIndex === TOTAL_SLIDES - 1;
  const effectivelyPaused = isPaused || isHolding || currentDuration === null;
  const animKey = String(slideIndex);

  const goNext = useCallback(() => {
    setDirection("next");
    setSlideIndex((prev) => Math.min(TOTAL_SLIDES - 1, prev + 1));
  }, []);

  const goPrev = useCallback(() => {
    setDirection("prev");
    setSlideIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const replayStory = useCallback(() => {
    setDirection("prev");
    setSlideIndex(0);
    setIsPaused(false);
  }, []);

  // Mark Wrapped as seen when opened during the Dec 30 to Jan 30 public window
  useEffect(() => {
    if (isPublicWindow && userEmail) {
      markWrappedSeen(data.year, userEmail);
    }
  }, [isPublicWindow, data.year, userEmail]);

  const fadeAudioTo = useCallback((targetVol: number, onComplete?: () => void) => {
    const audio = audioRef.current;
    if (!audio) return;
    if (fadeTimerRef.current !== null) {
      window.clearInterval(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
    const startVol = audio.volume;
    const steps = 16;
    let currentStep = 0;
    fadeTimerRef.current = window.setInterval(() => {
      currentStep += 1;
      const t = Math.min(1, currentStep / steps);
      audio.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * t));
      if (currentStep >= steps) {
        if (fadeTimerRef.current !== null) {
          window.clearInterval(fadeTimerRef.current);
          fadeTimerRef.current = null;
        }
        onComplete?.();
      }
    }, 35);
  }, []);

  const startBgm = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !audioAvailable || userToggledMuteRef.current) return;
    audio.muted = false;
    audio.volume = 0;
    audio
      .play()
      .then(() => {
        fadeAudioTo(WRAPPED_BGM_TARGET_VOLUME);
      })
      .catch(() => {
        // Autoplay blocked by browser until first user interaction
      });
  }, [audioAvailable, fadeAudioTo]);

  useEffect(() => {
    if (!audioAvailable) return;
    startBgm();

    const unlockOnGesture = () => {
      if (userToggledMuteRef.current) return;
      const audio = audioRef.current;
      if (audio && audio.paused) {
        startBgm();
      }
    };

    window.addEventListener("pointerdown", unlockOnGesture, { passive: true });
    window.addEventListener("keydown", unlockOnGesture);

    return () => {
      window.removeEventListener("pointerdown", unlockOnGesture);
      window.removeEventListener("keydown", unlockOnGesture);
    };
  }, [audioAvailable, startBgm]);

  useEffect(() => {
    return () => {
      if (fadeTimerRef.current !== null) {
        window.clearInterval(fadeTimerRef.current);
        fadeTimerRef.current = null;
      }
    };
  }, []);

  const handleToggleAudio = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !audioAvailable) return;
    userToggledMuteRef.current = true;

    if (!isMuted && !audio.paused) {
      setIsMuted(true);
      fadeAudioTo(0, () => {
        audio.pause();
      });
    } else {
      setIsMuted(false);
      audio.muted = false;
      audio.volume = 0;
      audio
        .play()
        .then(() => {
          fadeAudioTo(WRAPPED_BGM_TARGET_VOLUME);
        })
        .catch(() => {
          // Ignore playback rejection
        });
    }
  }, [audioAvailable, fadeAudioTo, isMuted]);

  // Auto-advance timer synchronized with slide reading duration + pause/hold state
  useEffect(() => {
    if (lastSlideKeyRef.current !== animKey) {
      lastSlideKeyRef.current = animKey;
      remainingMsRef.current = currentDuration ?? 0;
    }

    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }

    if (effectivelyPaused || currentDuration === null) {
      return;
    }

    const waitMs = Math.max(100, remainingMsRef.current);
    startedAtRef.current = performance.now();

    autoTimerRef.current = window.setTimeout(() => {
      autoTimerRef.current = null;
      remainingMsRef.current = 0;
      setDirection("next");
      setSlideIndex((prev) => Math.min(TOTAL_SLIDES - 1, prev + 1));
    }, waitMs);

    return () => {
      if (autoTimerRef.current !== null) {
        window.clearTimeout(autoTimerRef.current);
        autoTimerRef.current = null;
      }
      const elapsed = performance.now() - startedAtRef.current;
      remainingMsRef.current = Math.max(0, remainingMsRef.current - elapsed);
    };
  }, [animKey, currentDuration, effectivelyPaused]);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === "ArrowDown" || e.key === "ArrowRight") {
        e.preventDefault();
        goNext();
      } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      } else if (e.key === " ") {
        e.preventDefault();
        if (currentDuration !== null) setIsPaused((p) => !p);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentDuration, goNext, goPrev]);

  // Touch swipe gestures: UP (bottom -> top) -> Next, DOWN (top -> bottom) -> Previous
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    dragStartY.current = touch.clientY;
    dragStartX.current = touch.clientX;
    const scroller = slideScrollRef.current;
    if (scroller && scroller.scrollHeight > scroller.clientHeight + 2) {
      dragHasOverflowRef.current = true;
      dragStartScrollTopRef.current = scroller.scrollTop;
    } else {
      dragHasOverflowRef.current = false;
      dragStartScrollTopRef.current = 0;
    }
    setIsHolding(true);
  };

  const handleTouchCancel = () => {
    dragStartY.current = null;
    dragStartX.current = null;
    dragHasOverflowRef.current = false;
    dragStartScrollTopRef.current = 0;
    setIsHolding(false);
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    setIsHolding(false);
    if (dragStartY.current === null || dragStartX.current === null) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const dy = touch.clientY - dragStartY.current;
    const dx = touch.clientX - dragStartX.current;
    const hadOverflow = dragHasOverflowRef.current;
    const startScrollTop = dragStartScrollTopRef.current;
    dragStartY.current = null;
    dragStartX.current = null;
    dragHasOverflowRef.current = false;
    dragStartScrollTopRef.current = 0;

    if (Math.abs(dy) > 46 && Math.abs(dy) > Math.abs(dx) * 1.15) {
      const scroller = slideScrollRef.current;
      // When the slide overflows, only switch slides if the drag started at the matching scroll edge
      if (hadOverflow && scroller) {
        if (dy < 0) {
          const startedAtBottom =
            startScrollTop + scroller.clientHeight >= scroller.scrollHeight - 2;
          if (!startedAtBottom) return;
        } else {
          const startedAtTop = startScrollTop <= 2;
          if (!startedAtTop) return;
        }
      }

      if (dy < 0) {
        goNext();
      } else {
        goPrev();
      }
    }
  };

  const handleDownloadRecap = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    setDownloadState("idle");
    try {
      await downloadWrappedRecapPng({
        data,
        theme: currentColor,
        userName,
        language,
      });
      setDownloadState("done");
      window.setTimeout(() => setDownloadState("idle"), 2600);
    } catch (err) {
      console.error("[wrapped] Failed to export PNG recap:", err);
      setDownloadState("error");
      window.setTimeout(() => setDownloadState("idle"), 2600);
    } finally {
      setIsDownloading(false);
    }
  };

  // Count-up animated figures
  const animatedTxCount = Math.round(useCountUp(data.totalTransactions, animKey, 650));
  const animatedNetAmount = Math.round(useCountUp(data.netSurplus, animKey, 750));
  const animatedBiggestExpense = Math.round(
    useCountUp(data.biggestExpense?.amount ?? 0, animKey, 750)
  );
  const animatedSavingsRate = useCountUp(data.savingsRate, animKey, 750);

  const maxMonthCount = Math.max(1, ...data.monthlyActivity.map((m) => m.count));
  const maxDayAvg = Math.max(1, ...data.dayOfWeekAverages.map((d) => d.avgSpend));

  const totalFlow = data.totalIncome + data.totalExpenses;
  const incomeSharePct = totalFlow > 0 ? Math.round((data.totalIncome / totalFlow) * 100) : 50;
  const expenseSharePct = totalFlow > 0 ? 100 - incomeSharePct : 50;
  const spendToIncomeRatio =
    data.totalIncome > 0
      ? (data.totalExpenses / data.totalIncome) * 100
      : data.totalExpenses > 0
      ? 100
      : 0;
  const isSurplus = data.netSurplus >= 0;
  const overspendPct =
    data.totalIncome > 0 && !isSurplus
      ? Math.round(((data.totalExpenses - data.totalIncome) / data.totalIncome) * 1000) / 10
      : 0;
  const meterScaleMax = Math.max(120, Math.min(200, Math.ceil(spendToIncomeRatio / 20) * 20));
  const incomeBenchmarkLeft = (100 / meterScaleMax) * 100;
  const spendFillWidth = Math.min(100, (spendToIncomeRatio / meterScaleMax) * 100);

  return (
    <div
      className={`min-h-dvh w-full flex items-center justify-center p-0 sm:py-8 sm:px-6 overflow-x-hidden overscroll-y-none ${SURFACE.backdrop}`}
    >
      {/* Optional Background Instrumental Audio (BigRicePiano) */}
      <audio
        ref={audioRef}
        src={WRAPPED_BGM_SRC}
        loop
        preload="metadata"
        onCanPlay={() => setAudioAvailable(true)}
        onPlay={() => {
          setAudioPlaying(true);
          setIsMuted(false);
        }}
        onPause={() => setAudioPlaying(false)}
        onError={() => {
          setAudioAvailable(false);
          setAudioPlaying(false);
        }}
        className="hidden"
      />

      {/* Centered Phone-Style Vertical Frame (Dark Mode Only) */}
      <div
        className={`relative w-full h-dvh sm:h-[min(860px,calc(100dvh-4rem))] sm:max-w-[430px] sm:rounded-[2.25rem] sm:border flex flex-col overflow-hidden shadow-[0_32px_90px_-18px_rgba(0,0,0,0.8)] select-none ${SURFACE.frame}`}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchCancel}
      >
        {/* Ambient Background Glow Layer */}
        <div
          aria-hidden="true"
          className="wrapped-orb pointer-events-none absolute -inset-6 transition-all duration-700"
          style={{
            backgroundImage: getSlideGlow(slideIndex, currentColor.primary, currentColor.primaryLight),
            opacity: 0.92,
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(12,14,19,0.2)_0%,rgba(12,14,19,0.68)_100%)]"
        />

        {/* Ambient Floating Sparkles on Intro & Final Recap */}
        {(slideIndex === 0 || isFinalSlide) && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden z-[5]">
            {SPARKLE_PARTICLES.map((p, i) => (
              <span
                key={i}
                className="wrapped-sparkle absolute rounded-full"
                style={
                  {
                    left: p.left,
                    top: p.top,
                    width: `${p.size}px`,
                    height: `${p.size}px`,
                    backgroundColor: isFinalSlide
                      ? currentColor.primaryLight
                      : "rgba(255, 255, 255, 0.6)",
                    boxShadow: isFinalSlide
                      ? `0 0 12px ${currentColor.primaryLight}`
                      : "0 0 10px rgba(255,255,255,0.45)",
                    "--delay": p.delay,
                    "--dur": p.dur,
                    "--drift-x": p.drift,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
        )}

        {/* Minimal Transparent Header: ArrowLeft | Centered Circle Logo | Controls */}
        <header
          className="relative z-40 flex-shrink-0 px-5 pb-2 space-y-3"
          style={{ paddingTop: "max(1.25rem, env(safe-area-inset-top))" }}
        >
          {/* Continuous Auto-Advance Timer Bar */}
          <div
            className={`h-1 w-full rounded-full overflow-hidden ${SURFACE.progressTrack}`}
            role="progressbar"
            aria-label="Current slide timer"
          >
            {currentDuration !== null ? (
              <span
                key={animKey}
                className={`block h-full w-full rounded-full wrapped-progress-fill ${SURFACE.progressFill} ${
                  effectivelyPaused ? "wrapped-progress-paused" : ""
                }`}
                style={
                  {
                    "--wrapped-duration": `${currentDuration}ms`,
                  } as React.CSSProperties
                }
              />
            ) : (
              <span
                className="block h-full w-full rounded-full transition-colors duration-300"
                style={{ backgroundColor: currentColor.primary }}
              />
            )}
          </div>

          {/* Symmetric Header Row */}
          <div className="relative flex items-center justify-between min-h-8">
            <Link
              href="/account"
              aria-label="Back to Account"
              title="Back to Account"
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors flex-shrink-0 ${SURFACE.iconBtn}`}
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>

            <div className="absolute left-1/2 -translate-x-1/2 pointer-events-none flex items-center justify-center">
              <img
                src="/assets/icons/MoneyDocs_Logomark_Circle.png"
                alt="Money Docs"
                className={`w-8 h-8 rounded-full object-cover border shadow-sm ${SURFACE.logoBorder}`}
              />
            </div>

            <div className="flex items-center justify-end gap-1.5 flex-shrink-0">
              {audioAvailable && (
                <button
                  type="button"
                  onClick={handleToggleAudio}
                  aria-label={isMuted || !audioPlaying ? "Play background music" : "Mute background music"}
                  title={isMuted || !audioPlaying ? "Play music (BigRicePiano)" : "Mute music (BigRicePiano)"}
                  className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${SURFACE.iconBtn}`}
                >
                  {isMuted || !audioPlaying ? (
                    <VolumeX className="w-3.5 h-3.5" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                </button>
              )}

              {currentDuration !== null && (
                <button
                  type="button"
                  onClick={() => setIsPaused((prev) => !prev)}
                  aria-label={isPaused ? "Resume auto-advance" : "Pause auto-advance"}
                  title={isPaused ? "Resume" : "Pause"}
                  className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${SURFACE.iconBtn}`}
                >
                  {isPaused ? <Play className="w-3 h-3 ml-0.5" /> : <Pause className="w-3 h-3" />}
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Story Stage */}
        <main
          className="relative z-20 flex-1 min-h-0 overflow-hidden px-5 py-3 flex flex-col"
          onPointerDown={(e) => {
            if ((e.target as HTMLElement)?.closest("button, a")) return;
            setIsHolding(true);
          }}
          onPointerUp={() => setIsHolding(false)}
          onPointerCancel={() => setIsHolding(false)}
          onPointerLeave={() => setIsHolding(false)}
        >
          <div
            ref={slideScrollRef}
            key={animKey}
            className={`relative z-20 flex-1 min-h-0 flex flex-col overflow-y-auto overscroll-y-contain scrollbar-hide py-1 ${
              direction === "next" ? "wrapped-enter-next" : "wrapped-enter-prev"
            }`}
          >
            <div className="my-auto w-full">
            {/* SLIDE 1: INTRO */}
            {slideIndex === 0 && (
              <div className="space-y-6">
                <div
                  className="wrapped-reveal flex flex-wrap items-center gap-2"
                  style={{ "--d": "40ms" } as React.CSSProperties}
                >
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold tracking-wide uppercase ${SURFACE.softPill}`}
                  >
                    {tr(`${data.year} Edition`, `Edisi ${data.year}`)}
                  </span>
                </div>

                <div className="space-y-3">
                  <p
                    className={`wrapped-reveal text-sm font-semibold ${SURFACE.mutedText}`}
                    style={{ "--d": "110ms" } as React.CSSProperties}
                  >
                    {tr(`Hey, ${firstName}.`, `Hai, ${firstName}.`)}
                  </p>
                  <h1
                    className={`wrapped-reveal font-heading text-[2.85rem] leading-[1.02] font-extrabold tracking-tight ${SURFACE.headingText}`}
                    style={{ "--d": "180ms" } as React.CSSProperties}
                  >
                    {tr(`Your ${data.year}`, `${data.year} Kamu`)}
                    <br />
                    <span
                      className="bg-clip-text text-transparent"
                      style={{
                        backgroundImage:
                          "linear-gradient(120deg, #10b981 0%, #38bdf8 52%, #a78bfa 100%)",
                      }}
                    >
                      Money Wrapped
                    </span>
                  </h1>
                  <p
                    className={`wrapped-reveal text-sm leading-relaxed max-w-[31ch] ${SURFACE.mutedText}`}
                    style={{ "--d": "260ms" } as React.CSSProperties}
                  >
                    {tr(
                      "Every coffee run, paycheck, splurge, and shared tab, woven into your yearly story.",
                      "Setiap jajan kopi, gajian, belanja besar, dan patungan yang kamu catat dalam satu cerita tahunan."
                    )}
                  </p>
                </div>

                <div
                  className={`wrapped-reveal rounded-3xl p-4 grid grid-cols-2 gap-3 ${SURFACE.glassCard}`}
                  style={{ "--d": "340ms" } as React.CSSProperties}
                >
                  <div>
                    <p className={`text-[10px] font-bold uppercase tracking-wider ${SURFACE.subtleText}`}>
                      {tr("Transactions", "Transaksi")}
                    </p>
                    <p className={`font-heading text-3xl font-extrabold mt-0.5 tabular-nums ${SURFACE.headingText}`}>
                      {animatedTxCount.toLocaleString()}
                    </p>
                  </div>
                  <div className={`border-l pl-3 ${SURFACE.divider}`}>
                    <p className={`text-[10px] font-bold uppercase tracking-wider ${SURFACE.subtleText}`}>
                      {tr("Currency", "Mata Uang")}
                    </p>
                    <p className={`font-heading text-3xl font-extrabold mt-0.5 ${SURFACE.headingText}`}>
                      {currencyCode}
                    </p>
                  </div>
                </div>

                {audioAvailable && (
                  <p
                    className={`wrapped-reveal text-[11px] font-medium flex items-center gap-1.5 ${SURFACE.subtleText}`}
                    style={{ "--d": "400ms" } as React.CSSProperties}
                  >
                    <Volume2 className="w-3 h-3" />
                    <span>{tr("Music by BigRicePiano", "Musik oleh BigRicePiano")}</span>
                  </p>
                )}
              </div>
            )}

            {/* SLIDE 2: ACTIVITY & MOST ACTIVE MONTH */}
            {slideIndex === 1 && (
              <div className="space-y-5">
                <span
                  className={`wrapped-pop inline-flex w-fit items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider ${SURFACE.softPill}`}
                  style={{ "--d": "30ms" } as React.CSSProperties}
                >
                  <Calendar className="w-3.5 h-3.5 text-sky-400" />
                  {tr("Your Rhythm", "Ritme Kamu")}
                </span>

                <div className="wrapped-reveal" style={{ "--d": "110ms" } as React.CSSProperties}>
                  <p className={`text-sm font-semibold ${SURFACE.mutedText}`}>
                    {tr(`In ${data.year}, you logged`, `Sepanjang ${data.year}, kamu mencatat`)}
                  </p>
                  <p className={`font-heading text-6xl font-extrabold tracking-tight tabular-nums mt-1 ${SURFACE.headingText}`}>
                    {animatedTxCount.toLocaleString()}
                  </p>
                  <p className={`text-sm mt-1 ${SURFACE.mutedText}`}>
                    {tr(
                      data.totalTransactions === 1 ? "transaction" : "transactions",
                      "transaksi"
                    )}{" "}
                    {tr("across", "dalam")}{" "}
                    <span className={`font-bold ${SURFACE.headingText}`}>
                      {data.activeMonthsCount}{" "}
                      {tr(
                        data.activeMonthsCount === 1 ? "month" : "months",
                        "bulan"
                      )}
                    </span>
                  </p>
                </div>

                <div
                  className={`wrapped-reveal rounded-3xl p-4 ${SURFACE.glassCard}`}
                  style={{ "--d": "210ms" } as React.CSSProperties}
                >
                  {data.mostActiveMonth ? (
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className={`text-[10px] font-bold uppercase tracking-widest ${SURFACE.subtleText}`}>
                          {tr("Most Active Month", "Bulan Paling Aktif")}
                        </p>
                        <p className={`font-heading text-2xl font-extrabold mt-0.5 ${SURFACE.headingText}`}>
                          {isId
                            ? WRAPPED_MONTH_FULL_ID[data.mostActiveMonth.monthIndex]
                            : data.mostActiveMonth.fullLabel}
                        </p>
                        <p className={`text-xs mt-0.5 tabular-nums ${SURFACE.mutedText}`}>
                          {formatMoney(data.mostActiveMonth.expense, data.currency)}{" "}
                          {tr("spent", "terpakai")}
                        </p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <div className="inline-flex flex-col items-center justify-center px-3.5 py-2 rounded-2xl bg-sky-500/18 border border-sky-400/30">
                          <span className="font-heading text-2xl font-extrabold leading-none tabular-nums text-sky-300">
                            {data.mostActiveMonth.count}
                          </span>
                          <span className="text-[10px] font-bold uppercase tracking-wider mt-1 text-sky-200/80">
                            {tr("entries", "catatan")}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className={`text-sm ${SURFACE.mutedText}`}>
                      {tr("No active month yet this year.", "Belum ada bulan aktif tahun ini.")}
                    </p>
                  )}
                </div>

                <div
                  className={`wrapped-reveal rounded-3xl p-4 ${SURFACE.glassCard}`}
                  style={{ "--d": "300ms" } as React.CSSProperties}
                >
                  <div className="flex items-center justify-between mb-3">
                    <p className={`text-[11px] font-bold uppercase tracking-wider ${SURFACE.subtleText}`}>
                      {tr("Monthly Activity", "Aktivitas Bulanan")}
                    </p>
                    <p className={`text-[10px] font-semibold ${SURFACE.subtleText}`}>
                      {tr("Peak highlighted", "Puncak disorot")}
                    </p>
                  </div>
                  <div className="grid grid-cols-12 gap-1.5 items-end h-28">
                    {data.monthlyActivity.map((m, idx) => {
                      const isPeak =
                        data.mostActiveMonth !== null &&
                        m.monthIndex === data.mostActiveMonth.monthIndex &&
                        m.count > 0;
                      const heightPct =
                        m.count === 0 ? 5 : Math.max(14, Math.round((m.count / maxMonthCount) * 100));
                      const monthLabel = isId ? WRAPPED_MONTH_SHORT_ID[m.monthIndex] : m.label;
                      const monthFullLabel = isId ? WRAPPED_MONTH_FULL_ID[m.monthIndex] : m.fullLabel;
                      return (
                        <div
                          key={m.label}
                          className="h-full flex flex-col items-center justify-end gap-1.5 min-w-0"
                        >
                          <div className="w-full flex-1 flex items-end">
                            <div
                              className={`wrapped-bar-y w-full rounded-t-md rounded-b-sm ${
                                isPeak
                                  ? "bg-gradient-to-t from-sky-500 to-emerald-400 shadow-[0_0_16px_rgba(56,189,248,0.45)]"
                                  : m.count > 0
                                  ? SURFACE.chartInactive
                                  : "bg-white/6"
                              }`}
                              style={{
                                height: `${heightPct}%`,
                                animationDelay: `${260 + idx * 35}ms`,
                              }}
                              title={`${monthFullLabel}: ${m.count} ${tr("entries", "catatan")}`}
                            />
                          </div>
                          <span
                            className={`text-[9px] font-bold leading-none ${
                              isPeak ? "text-sky-300" : SURFACE.subtleText
                            }`}
                          >
                            {monthLabel[0]}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* SLIDE 3: CASH FLOW */}
            {slideIndex === 2 && (
              <div className="space-y-4">
                <span
                  className={`wrapped-pop inline-flex w-fit items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider ${SURFACE.softPill}`}
                  style={{ "--d": "30ms" } as React.CSSProperties}
                >
                  {isSurplus ? (
                    <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <TrendingDown className="w-3.5 h-3.5 text-rose-400" />
                  )}
                  Cash Flow
                </span>

                <div
                  className="wrapped-reveal space-y-2"
                  style={{ "--d": "110ms" } as React.CSSProperties}
                >
                  <p className={`text-sm font-semibold ${SURFACE.mutedText}`}>
                    {data.totalIncome === 0
                      ? tr("Your spending snapshot", "Ringkasan pengeluaranmu")
                      : isSurplus
                      ? tr("You finished the year ahead by", "Tahun ini kamu menutup saldo lebih")
                      : tr("Spending outpaced income by", "Pengeluaran melebihi pemasukan")}
                  </p>
                  <p
                    className={`font-heading text-[2.35rem] leading-[1.06] font-extrabold tracking-tight tabular-nums break-words ${
                      isSurplus ? "text-emerald-300" : "text-rose-300"
                    }`}
                  >
                    {isSurplus && animatedNetAmount > 0 ? "+" : ""}
                    {formatSignedMoney(animatedNetAmount, data.currency)}
                  </p>

                  {data.totalIncome > 0 && (
                    <div className="pt-0.5 flex items-center gap-2">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-extrabold tabular-nums border ${
                          isSurplus
                            ? "bg-emerald-400/14 border-emerald-400/30 text-emerald-300"
                            : "bg-rose-400/14 border-rose-400/30 text-rose-300"
                        }`}
                      >
                        {isSurplus
                          ? `${animatedSavingsRate.toFixed(1)}% ${tr("savings rate", "rasio tabungan")}`
                          : `${overspendPct.toFixed(1)}% ${tr("over income", "di atas pemasukan")}`}
                      </span>
                    </div>
                  )}
                </div>

                <div
                  className="wrapped-reveal grid grid-cols-2 gap-2.5"
                  style={{ "--d": "210ms" } as React.CSSProperties}
                >
                  <div className={`rounded-3xl p-4 space-y-2 ${SURFACE.glassCard}`}>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                        {tr("Income", "Pemasukan")}
                      </span>
                      <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                    </div>
                    <p className={`font-heading text-base font-extrabold tabular-nums leading-tight break-words ${SURFACE.headingText}`}>
                      {formatMoney(data.totalIncome, data.currency)}
                    </p>
                    <p className={`text-[10px] font-semibold tabular-nums ${SURFACE.subtleText}`}>
                      {incomeSharePct}% {tr("of flow", "dari arus kas")}
                    </p>
                  </div>

                  <div className={`rounded-3xl p-4 space-y-2 ${SURFACE.glassCard}`}>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-rose-300">
                        {tr("Expenses", "Pengeluaran")}
                      </span>
                      <TrendingDown className="w-3.5 h-3.5 text-rose-400" />
                    </div>
                    <p className={`font-heading text-base font-extrabold tabular-nums leading-tight break-words ${SURFACE.headingText}`}>
                      {formatMoney(data.totalExpenses, data.currency)}
                    </p>
                    <p className={`text-[10px] font-semibold tabular-nums ${SURFACE.subtleText}`}>
                      {expenseSharePct}% {tr("of flow", "dari arus kas")}
                    </p>
                  </div>
                </div>

                <div
                  className={`wrapped-reveal rounded-3xl p-4 space-y-4 ${SURFACE.glassCard}`}
                  style={{ "--d": "310ms" } as React.CSSProperties}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
                      <span className={SURFACE.subtleText}>
                        {tr("Cash Flow Split", "Porsi Cash Flow")}
                      </span>
                      <span className={SURFACE.mutedText}>
                        {incomeSharePct}% {tr("In", "Masuk")} · {expenseSharePct}% {tr("Out", "Keluar")}
                      </span>
                    </div>
                    <div className="flex h-3 w-full rounded-full overflow-hidden gap-1">
                      <div
                        className="wrapped-bar-x h-full rounded-l-full bg-gradient-to-r from-emerald-500 to-teal-400"
                        style={{
                          width: `${Math.max(4, incomeSharePct)}%`,
                          animationDelay: "280ms",
                        }}
                      />
                      <div
                        className="wrapped-bar-x h-full rounded-r-full bg-gradient-to-r from-rose-500 to-orange-400"
                        style={{
                          width: `${Math.max(4, expenseSharePct)}%`,
                          animationDelay: "360ms",
                        }}
                      />
                    </div>
                  </div>

                  {data.totalIncome > 0 && (
                    <div className={`pt-3 border-t space-y-2 ${SURFACE.divider}`}>
                      <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
                        <span className={SURFACE.subtleText}>
                          {tr("Spend vs. Income", "Belanja vs Pemasukan")}
                        </span>
                        <span
                          className={`tabular-nums ${
                            isSurplus ? "text-emerald-300" : "text-rose-300"
                          }`}
                        >
                          {Math.round(spendToIncomeRatio)}% {tr("spent", "terpakai")}
                        </span>
                      </div>
                      <div className={`relative h-2.5 w-full rounded-full overflow-visible ${SURFACE.barTrack}`}>
                        <div
                          className={`wrapped-bar-x h-full rounded-full ${
                            isSurplus
                              ? "bg-gradient-to-r from-emerald-500 to-teal-400"
                              : "bg-gradient-to-r from-orange-400 to-rose-500"
                          }`}
                          style={{
                            width: `${Math.max(4, spendFillWidth)}%`,
                            animationDelay: "420ms",
                          }}
                        />
                        <div
                          aria-hidden="true"
                          className="absolute -top-1 -bottom-1 w-0.5 rounded-full bg-white/85"
                          style={{ left: `${incomeBenchmarkLeft}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10px]">
                        <span className={SURFACE.subtleText}>0%</span>
                        <span className={`font-semibold ${SURFACE.mutedText}`}>
                          {tr("100% income line", "batas 100% pemasukan")}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* SLIDE 4: TOP 3 SPENDING CATEGORIES */}
            {slideIndex === 3 && (
              <div className="space-y-5">
                <span
                  className={`wrapped-pop inline-flex w-fit items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider ${SURFACE.softPill}`}
                  style={{ "--d": "30ms" } as React.CSSProperties}
                >
                  <Flame className="w-3.5 h-3.5 text-orange-400" />
                  Top Categories
                </span>

                <div className="wrapped-reveal" style={{ "--d": "110ms" } as React.CSSProperties}>
                  <h2 className={`font-heading text-3xl font-extrabold tracking-tight ${SURFACE.headingText}`}>
                    {tr("Where your money went", "Ke mana uangmu pergi")}
                  </h2>
                  <p className={`text-sm mt-1 ${SURFACE.mutedText}`}>
                    {tr(
                      `Your top 3 out of ${data.expenseCategoryCount} spending ${
                        data.expenseCategoryCount === 1 ? "category" : "categories"
                      }.`,
                      `3 kategori teratas dari ${data.expenseCategoryCount} kategori pengeluaranmu.`
                    )}
                  </p>
                </div>

                {data.topCategories.length > 0 ? (
                  <div className="space-y-3">
                    {data.topCategories.map((cat, idx) => (
                      <div
                        key={cat.parentId}
                        className={`wrapped-reveal rounded-3xl p-4 space-y-3 ${SURFACE.glassCard}`}
                        style={{ "--d": `${190 + idx * 110}ms` } as React.CSSProperties}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className={`text-xs font-extrabold w-6 text-center tabular-nums flex-shrink-0 ${SURFACE.subtleText}`}>
                              #{idx + 1}
                            </span>
                            <CategoryIcon categoryId={cat.parentId} size="md" />
                            <div className="min-w-0">
                              <p className={`font-bold text-sm truncate ${SURFACE.headingText}`}>
                                {translateWrappedCategory(cat.name, language)}
                              </p>
                              <p className={`text-[11px] tabular-nums ${SURFACE.subtleText}`}>
                                {cat.count} {tr(cat.count === 1 ? "entry" : "entries", "catatan")}
                              </p>
                            </div>
                          </div>
                          <div className="text-right flex-shrink-0">
                            <p className={`font-heading text-base font-extrabold tabular-nums ${SURFACE.headingText}`}>
                              {formatMoney(cat.amount, data.currency)}
                            </p>
                            <p className="text-xs font-bold tabular-nums" style={{ color: cat.color }}>
                              {cat.percentage.toFixed(1)}%
                            </p>
                          </div>
                        </div>

                        <div className={`h-2.5 w-full rounded-full overflow-hidden ${SURFACE.barTrack}`}>
                          <div
                            className="wrapped-bar-x h-full rounded-full"
                            style={{
                              width: `${Math.max(4, Math.min(100, cat.percentage))}%`,
                              backgroundColor: cat.color,
                              animationDelay: `${320 + idx * 120}ms`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className={`wrapped-reveal rounded-3xl p-6 text-center ${SURFACE.glassCard}`}>
                    <p className={`text-sm ${SURFACE.mutedText}`}>
                      {tr(
                        `No expense categories recorded for ${data.year}.`,
                        `Belum ada kategori pengeluaran tercatat di ${data.year}.`
                      )}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* SLIDE 5: MOST FREQUENT MERCHANT & BIGGEST EXPENSE */}
            {slideIndex === 4 && (
              <div className="space-y-4">
                <span
                  className={`wrapped-pop inline-flex w-fit items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider ${SURFACE.softPill}`}
                  style={{ "--d": "30ms" } as React.CSSProperties}
                >
                  <Store className="w-3.5 h-3.5 text-amber-400" />
                  Headliners
                </span>

                <h2
                  className={`wrapped-reveal font-heading text-3xl font-extrabold tracking-tight ${SURFACE.headingText}`}
                  style={{ "--d": "110ms" } as React.CSSProperties}
                >
                  {tr("Habits & splurges", "Kebiasaan & belanja besar")}
                </h2>

                <div
                  className={`wrapped-reveal rounded-3xl p-5 space-y-2.5 ${SURFACE.glassCard}`}
                  style={{ "--d": "200ms" } as React.CSSProperties}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                      {tr("Most Frequent Spot", "Tempat Paling Sering")}
                    </p>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${SURFACE.softPill}`}>
                      {data.mostFrequentMerchant
                        ? `${data.mostFrequentMerchant.count}× ${tr("logged", "dicatat")}`
                        : tr("None", "Tidak ada")}
                    </span>
                  </div>

                  {data.mostFrequentMerchant ? (
                    <>
                      <p className={`font-heading text-2xl font-extrabold tracking-tight break-words ${SURFACE.headingText}`}>
                        {data.mostFrequentMerchant.name}
                      </p>
                      <p className={`text-xs tabular-nums ${SURFACE.mutedText}`}>
                        {tr("Total spent:", "Total belanja:")}{" "}
                        <span className={`font-bold ${SURFACE.headingText}`}>
                          {formatMoney(data.mostFrequentMerchant.total, data.currency)}
                        </span>
                      </p>
                    </>
                  ) : (
                    <p className={`text-sm ${SURFACE.mutedText}`}>
                      {tr("No recurring merchants yet this year.", "Belum ada tempat langganan tahun ini.")}
                    </p>
                  )}
                </div>

                <div
                  className={`wrapped-reveal rounded-3xl p-5 space-y-3 ${SURFACE.glassCard}`}
                  style={{ "--d": "310ms" } as React.CSSProperties}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-rose-300">
                      {tr("Biggest Single Expense", "Pengeluaran Terbesar")}
                    </p>
                    {data.biggestExpense && (
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${SURFACE.softPill}`}>
                        {data.biggestExpense.dateLabel}
                      </span>
                    )}
                  </div>

                  {data.biggestExpense ? (
                    <>
                      <div className="flex items-center gap-3 min-w-0">
                        <CategoryIcon categoryId={data.biggestExpense.categoryId} size="md" />
                        <div className="min-w-0">
                          <p className={`font-bold text-base leading-snug break-words ${SURFACE.headingText}`}>
                            {data.biggestExpense.title}
                          </p>
                          <p className={`text-xs ${SURFACE.subtleText}`}>
                            {translateWrappedCategory(data.biggestExpense.categoryName, language)}
                          </p>
                        </div>
                      </div>
                      <p className="font-heading text-3xl font-extrabold tabular-nums tracking-tight text-rose-300">
                        {formatMoney(animatedBiggestExpense, data.currency)}
                      </p>
                    </>
                  ) : (
                    <p className={`text-sm ${SURFACE.mutedText}`}>
                      {tr(
                        `No expenses recorded for ${data.year}.`,
                        `Belum ada pengeluaran tercatat di ${data.year}.`
                      )}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* SLIDE 6: HIGHEST AVERAGE SPEND DAY OF WEEK */}
            {slideIndex === 5 && (
              <div className="space-y-5">
                <span
                  className={`wrapped-pop inline-flex w-fit items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider ${SURFACE.softPill}`}
                  style={{ "--d": "30ms" } as React.CSSProperties}
                >
                  <Calendar className="w-3.5 h-3.5 text-violet-400" />
                  {tr("Weekly Pattern", "Pola Mingguan")}
                </span>

                <div className="wrapped-reveal" style={{ "--d": "110ms" } as React.CSSProperties}>
                  <p className={`text-sm font-semibold ${SURFACE.mutedText}`}>
                    {tr("Your wallet worked hardest on", "Dompetmu paling aktif di hari")}
                  </p>
                  <h2 className={`font-heading text-5xl font-extrabold tracking-tight mt-1 ${SURFACE.headingText}`}>
                    {data.highestAvgSpendDay
                      ? isId
                        ? WRAPPED_DAY_FULL_ID[data.highestAvgSpendDay.dayIndex]
                        : `${data.highestAvgSpendDay.fullName}s`
                      : tr("None", "Tidak ada")}
                  </h2>
                  {data.highestAvgSpendDay && (
                    <p className={`text-sm mt-1.5 tabular-nums ${SURFACE.mutedText}`}>
                      {tr("Averaging", "Rata-rata")}{" "}
                      <span className="font-bold text-violet-300">
                        {formatMoney(data.highestAvgSpendDay.avgSpend, data.currency)}
                      </span>{" "}
                      {tr(
                        `per active ${data.highestAvgSpendDay.shortName}`,
                        `per hari ${WRAPPED_DAY_FULL_ID[data.highestAvgSpendDay.dayIndex]} aktif`
                      )}
                    </p>
                  )}
                </div>

                <div
                  className={`wrapped-reveal rounded-3xl p-4 ${SURFACE.glassCard}`}
                  style={{ "--d": "230ms" } as React.CSSProperties}
                >
                  <div className="grid grid-cols-7 gap-2 items-end h-40">
                    {data.dayOfWeekAverages.map((d, idx) => {
                      const isPeak =
                        data.highestAvgSpendDay !== null &&
                        d.dayIndex === data.highestAvgSpendDay.dayIndex &&
                        d.avgSpend > 0;
                      const heightPct =
                        d.avgSpend === 0
                          ? 4
                          : Math.max(14, Math.round((d.avgSpend / maxDayAvg) * 100));
                      const dayShortLabel = isId ? WRAPPED_DAY_SHORT_ID[d.dayIndex] : d.shortName;
                      const dayFullLabel = isId ? WRAPPED_DAY_FULL_ID[d.dayIndex] : d.fullName;
                      return (
                        <div
                          key={d.shortName}
                          className="h-full flex flex-col items-center justify-end gap-1.5 min-w-0"
                        >
                          <span
                            className={`text-[9px] font-bold tabular-nums leading-none ${
                              isPeak ? "text-violet-300" : SURFACE.subtleText
                            }`}
                          >
                            {d.avgSpend > 0
                              ? formatCompactMoney(d.avgSpend, data.currency).replace(/^[^\d-]+/, "")
                              : "0"}
                          </span>
                          <div className="w-full flex-1 flex items-end">
                            <div
                              className={`wrapped-bar-y w-full rounded-t-lg rounded-b-sm ${
                                isPeak
                                  ? "bg-gradient-to-t from-violet-500 to-cyan-400 shadow-[0_0_20px_rgba(139,92,246,0.45)]"
                                  : d.avgSpend > 0
                                  ? SURFACE.chartInactive
                                  : "bg-white/6"
                              }`}
                              style={{
                                height: `${heightPct}%`,
                                animationDelay: `${260 + idx * 55}ms`,
                              }}
                              title={`${dayFullLabel}: ${tr("avg", "rata-rata")} ${formatMoney(d.avgSpend, data.currency)} (${d.activeDays} ${tr("active days", "hari aktif")})`}
                            />
                          </div>
                          <span
                            className={`text-[10px] font-bold leading-none ${
                              isPeak ? "text-violet-300" : SURFACE.subtleText
                            }`}
                          >
                            {dayShortLabel}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* SLIDE 7: RECEIVABLES (LENT VS CLAIMABLE) */}
            {slideIndex === 6 && (
              <div className="space-y-5">
                <span
                  className={`wrapped-pop inline-flex w-fit items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider ${SURFACE.softPill}`}
                  style={{ "--d": "30ms" } as React.CSSProperties}
                >
                  <HandCoins className="w-3.5 h-3.5 text-cyan-400" />
                  Receivables
                </span>

                <div className="wrapped-reveal" style={{ "--d": "110ms" } as React.CSSProperties}>
                  <h2 className={`font-heading text-3xl font-extrabold tracking-tight ${SURFACE.headingText}`}>
                    Lent vs. Claimable
                  </h2>
                  <p className={`text-sm mt-1 ${SURFACE.mutedText}`}>
                    {tr(
                      "Every split bill, advance, and pending reimbursement tracked.",
                      "Semua patungan, talangan, dan klaim yang tercatat."
                    )}
                  </p>
                </div>

                {data.receivables.hasAny ? (
                  <div className="space-y-3">
                    <div
                      className={`wrapped-reveal rounded-3xl p-5 space-y-2 ${SURFACE.glassCard}`}
                      style={{ "--d": "200ms" } as React.CSSProperties}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-xl bg-cyan-500/18 border border-cyan-400/30 flex items-center justify-center text-cyan-400">
                            <HandCoins className="w-4.5 h-4.5" />
                          </div>
                          <div>
                            <p className={`font-bold text-sm ${SURFACE.headingText}`}>Lent</p>
                            <p className={`text-[11px] ${SURFACE.subtleText}`}>
                              {data.receivables.lentCount}{" "}
                              {tr(
                                data.receivables.lentCount === 1 ? "record" : "records",
                                "catatan"
                              )}
                            </p>
                          </div>
                        </div>
                        <p className="font-heading text-xl font-extrabold tabular-nums text-cyan-300">
                          {formatMoney(data.receivables.lentTotal, data.currency)}
                        </p>
                      </div>
                      <div className={`flex items-center justify-between text-xs pt-2 border-t tabular-nums ${SURFACE.divider} ${SURFACE.mutedText}`}>
                        <span>
                          {tr("Repaid:", "Terbayar:")} {formatMoney(data.receivables.lentRepaid, data.currency)}
                        </span>
                        <span className="font-semibold">
                          {tr("Pending:", "Menunggu:")} {formatMoney(data.receivables.lentPending, data.currency)}
                        </span>
                      </div>
                    </div>

                    <div
                      className={`wrapped-reveal rounded-3xl p-5 space-y-2 ${SURFACE.glassCard}`}
                      style={{ "--d": "300ms" } as React.CSSProperties}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-xl bg-emerald-500/18 border border-emerald-400/30 flex items-center justify-center text-emerald-400">
                            <Coins className="w-4.5 h-4.5" />
                          </div>
                          <div>
                            <p className={`font-bold text-sm ${SURFACE.headingText}`}>Claimable</p>
                            <p className={`text-[11px] ${SURFACE.subtleText}`}>
                              {data.receivables.claimableCount}{" "}
                              {tr(
                                data.receivables.claimableCount === 1 ? "record" : "records",
                                "catatan"
                              )}
                            </p>
                          </div>
                        </div>
                        <p className="font-heading text-xl font-extrabold tabular-nums text-emerald-300">
                          {formatMoney(data.receivables.claimableTotal, data.currency)}
                        </p>
                      </div>
                      <div className={`flex items-center justify-between text-xs pt-2 border-t tabular-nums ${SURFACE.divider} ${SURFACE.mutedText}`}>
                        <span>
                          {tr("Claimed:", "Diklaim:")} {formatMoney(data.receivables.claimableRepaid, data.currency)}
                        </span>
                        <span className="font-semibold">
                          {tr("Pending:", "Menunggu:")} {formatMoney(data.receivables.claimablePending, data.currency)}
                        </span>
                      </div>
                    </div>

                    <div
                      className={`wrapped-reveal rounded-2xl px-4 py-3 flex items-center justify-between ${SURFACE.glassCard}`}
                      style={{ "--d": "390ms" } as React.CSSProperties}
                    >
                      <span className={`text-xs font-semibold ${SURFACE.mutedText}`}>
                        {tr("Still coming back to you", "Masih akan kembali padamu")}
                      </span>
                      <span className={`font-heading text-base font-extrabold tabular-nums ${SURFACE.headingText}`}>
                        {formatMoney(data.receivables.totalPending, data.currency)}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div
                    className={`wrapped-reveal rounded-3xl p-6 text-center space-y-2 ${SURFACE.glassCard}`}
                    style={{ "--d": "200ms" } as React.CSSProperties}
                  >
                    <p className="text-3xl" aria-hidden="true">🤝</p>
                    <p className={`font-bold text-sm ${SURFACE.headingText}`}>
                      {tr(`All square in ${data.year}`, `Semua beres di ${data.year}`)}
                    </p>
                    <p className={`text-xs leading-relaxed ${SURFACE.mutedText}`}>
                      {tr(
                        "No Lent or Claimable receivables were logged in this period.",
                        "Tidak ada catatan Lent atau Claimable pada periode ini."
                      )}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* SLIDE 8: USER THEME COLOR RECAP + DOWNLOAD */}
            {isFinalSlide && (
              <div className="flex flex-col items-center justify-center gap-3 w-full">
                <article
                  aria-label={`${data.year} Money Docs Wrapped Summary Card`}
                  className={`wrapped-reveal relative w-full rounded-[1.75rem] p-4 sm:p-5 overflow-hidden space-y-3 border ${SURFACE.summaryCard}`}
                  style={
                    {
                      borderColor: currentColor.border,
                      "--d": "40ms",
                    } as React.CSSProperties
                  }
                >
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 top-0 h-1.5"
                    style={{
                      background: `linear-gradient(90deg, ${currentColor.primaryDark}, ${currentColor.primary}, ${currentColor.primaryLight})`,
                    }}
                  />

                  <div className="flex items-center gap-2 pt-0.5">
                    <img
                      src="/assets/icons/MoneyDocs_Logomark_Square.png"
                      alt="Money Docs"
                      className={`w-5 h-5 rounded-[5px] object-cover border ${SURFACE.logoBorder}`}
                    />
                    <span
                      className="text-[10px] font-extrabold uppercase tracking-[0.13em]"
                      style={{ color: currentColor.primaryLight }}
                    >
                      Money Docs Wrapped · {data.year}
                    </span>
                  </div>

                  <div className="flex items-start gap-3">
                    <div
                      className="wrapped-pop w-11 h-11 rounded-2xl flex items-center justify-center text-2xl flex-shrink-0"
                      style={
                        {
                          backgroundColor: currentColor.subtle,
                          border: `1px solid ${currentColor.border}`,
                          "--d": "180ms",
                        } as React.CSSProperties
                      }
                      aria-hidden="true"
                    >
                      {data.persona.emoji}
                    </div>
                    <div className="min-w-0">
                      <span
                        className="text-[9px] font-extrabold uppercase tracking-widest"
                        style={{ color: currentColor.primaryLight }}
                      >
                        {data.persona.badge}
                      </span>
                      <h2 className={`font-heading text-lg sm:text-xl font-extrabold leading-tight tracking-tight ${SURFACE.headingText}`}>
                        {data.persona.title}
                      </h2>
                      <p className={`text-[11px] leading-snug mt-0.5 ${SURFACE.mutedText}`}>
                        {translateWrappedPersonaTagline(
                          data.persona.id,
                          data.persona.tagline,
                          language
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-2xl p-2.5 border bg-white/[0.045] border-white/[0.09]">
                      <p className={`text-[9px] font-bold uppercase tracking-wider ${SURFACE.subtleText}`}>
                        {tr("Income", "Pemasukan")}
                      </p>
                      <p className="font-heading text-sm font-extrabold tabular-nums mt-0.5 truncate text-emerald-300">
                        {formatCompactMoney(data.totalIncome, data.currency)}
                      </p>
                    </div>
                    <div className="rounded-2xl p-2.5 border bg-white/[0.045] border-white/[0.09]">
                      <p className={`text-[9px] font-bold uppercase tracking-wider ${SURFACE.subtleText}`}>
                        {tr("Expenses", "Pengeluaran")}
                      </p>
                      <p className="font-heading text-sm font-extrabold tabular-nums mt-0.5 truncate text-rose-300">
                        {formatCompactMoney(data.totalExpenses, data.currency)}
                      </p>
                    </div>
                    <div className="rounded-2xl p-2.5 border bg-white/[0.045] border-white/[0.09]">
                      <p className={`text-[9px] font-bold uppercase tracking-wider ${SURFACE.subtleText}`}>
                        {isSurplus
                          ? tr("Net Surplus", "Surplus Bersih")
                          : tr("Net Deficit", "Defisit Bersih")}
                      </p>
                      <p className={`font-heading text-sm font-extrabold tabular-nums mt-0.5 truncate ${SURFACE.headingText}`}>
                        {isSurplus && data.netSurplus > 0 ? "+" : ""}
                        {formatCompactMoney(data.netSurplus, data.currency)}
                      </p>
                    </div>
                    <div className="rounded-2xl p-2.5 border bg-white/[0.045] border-white/[0.09]">
                      <p className={`text-[9px] font-bold uppercase tracking-wider ${SURFACE.subtleText}`}>
                        {isSurplus
                          ? tr("Savings Rate", "Rasio Tabungan")
                          : tr("Deficit Rate", "Rasio Defisit")}
                      </p>
                      <p
                        className="font-heading text-sm font-extrabold tabular-nums mt-0.5"
                        style={{ color: currentColor.primaryLight }}
                      >
                        {data.savingsRate.toFixed(1)}%
                      </p>
                    </div>
                  </div>

                  {data.topCategories.length > 0 && (
                    <div className={`pt-2 border-t space-y-1.5 ${SURFACE.divider}`}>
                      <p className={`text-[9px] font-bold uppercase tracking-widest ${SURFACE.subtleText}`}>
                        Top Categories
                      </p>
                      <div className="space-y-1">
                        {data.topCategories.map((cat, idx) => (
                          <div key={cat.parentId} className="flex items-center justify-between gap-2 text-[11px]">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-2 h-2 rounded-full flex-shrink-0"
                                style={{
                                  backgroundColor:
                                    idx === 0
                                      ? currentColor.primaryLight
                                      : idx === 1
                                      ? currentColor.primary
                                      : currentColor.primaryDark,
                                }}
                              />
                              <span className={`font-semibold truncate ${SURFACE.headingText}`}>
                                {idx + 1}. {translateWrappedCategory(cat.name, language)}
                              </span>
                            </div>
                            <span className={`font-bold tabular-nums flex-shrink-0 ${SURFACE.mutedText}`}>
                              {cat.percentage.toFixed(0)}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className={`grid grid-cols-2 gap-x-3 gap-y-1 pt-2 border-t text-[10px] ${SURFACE.divider}`}>
                    <div className="min-w-0">
                      <span className={SURFACE.subtleText}>{tr("Entries:", "Catatan:")} </span>
                      <span className={`font-bold tabular-nums ${SURFACE.headingText}`}>
                        {data.totalTransactions}
                      </span>
                    </div>
                    <div className="min-w-0 truncate">
                      <span className={SURFACE.subtleText}>{tr("Peak Month:", "Bulan Puncak:")} </span>
                      <span className={`font-bold ${SURFACE.headingText}`}>
                        {data.mostActiveMonth
                          ? isId
                            ? WRAPPED_MONTH_SHORT_ID[data.mostActiveMonth.monthIndex]
                            : data.mostActiveMonth.label
                          : tr("None", "Tidak ada")}
                      </span>
                    </div>
                    <div className="min-w-0 truncate">
                      <span className={SURFACE.subtleText}>{tr("Top Spot:", "Tempat Teratas:")} </span>
                      <span className={`font-bold ${SURFACE.headingText}`}>
                        {data.mostFrequentMerchant?.name ?? tr("None", "Tidak ada")}
                      </span>
                    </div>
                    <div className="min-w-0 truncate">
                      <span className={SURFACE.subtleText}>{tr("Peak Day:", "Hari Puncak:")} </span>
                      <span className={`font-bold ${SURFACE.headingText}`}>
                        {data.highestAvgSpendDay
                          ? isId
                            ? WRAPPED_DAY_SHORT_ID[data.highestAvgSpendDay.dayIndex]
                            : data.highestAvgSpendDay.shortName
                          : tr("None", "Tidak ada")}
                      </span>
                    </div>
                  </div>

                  <div className={`pt-2 border-t flex items-center justify-between text-[10px] ${SURFACE.divider}`}>
                    <span className={`font-semibold truncate pr-2 ${SURFACE.subtleText}`}>
                      {data.receivables.hasAny
                        ? `Lent ${formatCompactMoney(data.receivables.lentTotal, data.currency)} · Claim ${formatCompactMoney(data.receivables.claimableTotal, data.currency)}`
                        : tr("Balanced Ledger", "Catatan Seimbang")}
                    </span>
                    <span
                      className="font-extrabold flex-shrink-0"
                      style={{ color: currentColor.primaryLight }}
                    >
                      {firstName} · {currencyCode}
                    </span>
                  </div>
                </article>

                <div
                  className="wrapped-reveal flex items-center justify-center gap-2 w-full"
                  style={{ "--d": "200ms" } as React.CSSProperties}
                >
                  <button
                    type="button"
                    onClick={handleDownloadRecap}
                    disabled={isDownloading}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs font-bold text-white transition-all cursor-pointer hover:brightness-110 active:scale-[0.98] disabled:opacity-70"
                    style={{
                      background: currentColor.gradient,
                      boxShadow: `0 10px 24px -8px ${currentColor.glow}`,
                    }}
                  >
                    {isDownloading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>{tr("Saving PNG...", "Menyimpan PNG...")}</span>
                      </>
                    ) : downloadState === "done" ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>{tr("Recap Downloaded", "Recap Terunduh")}</span>
                      </>
                    ) : downloadState === "error" ? (
                      <>
                        <Download className="w-3.5 h-3.5" />
                        <span>{tr("Try Again", "Coba Lagi")}</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-3.5 h-3.5" />
                        <span>{tr("Download Recap", "Unduh Recap")}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={replayStory}
                    aria-label={tr("Replay story", "Putar ulang cerita")}
                    title={tr("Replay", "Putar ulang")}
                    className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 transition-all cursor-pointer ${SURFACE.iconBtn}`}
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
            </div>
          </div>
        </main>

        {/* Minimal Footer Gesture Cue */}
        <footer
          className="relative z-30 flex-shrink-0 px-5 pt-2 flex items-center justify-center"
          style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}
        >
          {!isFinalSlide ? (
            <button
              type="button"
              onClick={goNext}
              className={`inline-flex flex-col items-center gap-0.5 cursor-pointer bg-transparent border-0 p-1 focus:outline-none ${SURFACE.subtleText}`}
              aria-label={tr("Swipe up for next", "Geser ke atas untuk lanjut")}
            >
              <ChevronUp className="w-4 h-4 wrapped-bounce-cue" />
              <span className="text-[10px] font-semibold tracking-wide">
                {slideIndex === 0
                  ? tr("Swipe up to explore", "Geser ke atas untuk mulai")
                  : isHolding || isPaused
                  ? tr("Paused · Swipe up for next", "Dijeda · Geser ke atas")
                  : tr("Swipe up for next", "Geser ke atas untuk lanjut")}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={goPrev}
              className={`inline-flex items-center gap-1.5 cursor-pointer bg-transparent border-0 p-1 text-[10px] font-semibold tracking-wide focus:outline-none ${SURFACE.subtleText}`}
              aria-label={tr("Swipe down to go back", "Geser ke bawah untuk kembali")}
            >
              <span>{tr("Swipe down to revisit", "Geser ke bawah untuk lihat lagi")}</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          )}
        </footer>

        <span className="sr-only">
          Swipe up or press Arrow Down for next slide. Swipe down or press Arrow Up for previous slide. Press Space to pause or resume.
        </span>
      </div>
    </div>
  );
}
