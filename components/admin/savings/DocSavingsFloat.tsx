"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { PiggyBank, Sparkles, X } from "lucide-react";
import { DocAvatar } from "./SavingsMiniAiCard";
import type { SavingsCoachTone } from "@/lib/savingsCoach";
import { useLanguage } from "@/context/LanguageContext";

interface DocChatPreset {
  id: string;
  tag: string;
  tagId: string;
  text: string;
  textId: string;
  tone?: SavingsCoachTone;
}

const DOC_CHAT_PRESETS: DocChatPreset[] = [
  {
    id: "glasses-check",
    tag: "Doc",
    tagId: "Doc",
    text: "*Adjusts glasses* Wanna see how your savings pace is looking today?",
    textId: "*Membetulkan kacamata* Mau lihat laju tabunganmu hari ini?",
    tone: "info",
  },
  {
    id: "leftover-budget",
    tag: "Savings Tip",
    tagId: "Tips Tabungan",
    text: "Psst! Got leftover budget? Let's turn it into real savings!",
    textId: "Psst! Ada sisa anggaran? Yuk ubah jadi tabungan nyata!",
    tone: "success",
  },
  {
    id: "offense-defense",
    tag: "Doc's Motto",
    tagId: "Motto Doc",
    text: "Budgets play defense. Your Savings Plan plays offense!",
    textId: "Anggaran menjaga pertahanan. Rencana Tabunganmu menyerang!",
    tone: "info",
  },
  {
    id: "high-five",
    tag: "Doc",
    tagId: "Doc",
    text: "Knock knock! Your piggy bank is waiting for a high-five.",
    textId: "Tok tok! Celenganmu lagi nunggu tos nih.",
    tone: "success",
  },
  {
    id: "future-self",
    tag: "Savings Tip",
    tagId: "Tips Tabungan",
    text: "Pay future-you first! Tap to check your Savings Plan.",
    textId: "Bayar dirimu di masa depan dulu! Ketuk untuk cek Rencana Tabungan.",
    tone: "info",
  },
  {
    id: "small-surplus",
    tag: "Pace Check",
    tagId: "Cek Laju",
    text: "Even tiny daily surpluses snowball fast. Wanna check yours?",
    textId: "Surplus harian kecil pun cepat menumpuk. Mau cek punyamu?",
    tone: "success",
  },
  {
    id: "snacks-interest",
    tag: "Doc",
    tagId: "Doc",
    text: "I brought snacks and compound interest. Mostly interest.",
    textId: "Aku bawa camilan dan bunga majemuk. Kebanyakan sih bunganya.",
    tone: "info",
  },
  {
    id: "under-budget",
    tag: "Pro Move",
    tagId: "Langkah Jitu",
    text: "Under budget this week? Lock that extra cash into savings!",
    textId: "Hemat minggu ini? Kunci uang ekstra itu ke tabungan!",
    tone: "success",
  },
  {
    id: "daily-target",
    tag: "Pace Check",
    tagId: "Cek Laju",
    text: "Curious how much you should've saved by today? Ask me inside!",
    textId: "Penasaran berapa yang harusnya sudah ditabung hari ini? Tanya aku di dalam!",
    tone: "info",
  },
  {
    id: "unstoppable-duo",
    tag: "Doc",
    tagId: "Doc",
    text: "Me + your budget = unstoppable savings duo.",
    textId: "Aku + anggaranmu = duo tabungan tak terhentikan.",
    tone: "success",
  },
  {
    id: "guarding-piggy",
    tag: "Doc",
    tagId: "Doc",
    text: "No pressure, just casually guarding your savings goals over here.",
    textId: "Santai saja, aku cuma lagi menjaga target tabunganmu di sini.",
    tone: "neutral",
  },
  {
    id: "coffee-math",
    tag: "Fun Math",
    tagId: "Hitung Seru",
    text: "Skipped one impulse buy? That's basically a savings superpower.",
    textId: "Melewatkan satu belanja impulsif? Itu kekuatan super menabung.",
    tone: "success",
  },
  {
    id: "peek-plan",
    tag: "Quick Jump",
    tagId: "Pintasan",
    text: "Tap me anytime to peek at your Savings Plan & allocations!",
    textId: "Ketuk aku kapan saja untuk mengintip Rencana Tabungan & alokasinya!",
    tone: "info",
  },
  {
    id: "milestone-check",
    tag: "Goal Check",
    tagId: "Cek Target",
    text: "How close are you to your next savings milestone? Let's check!",
    textId: "Seberapa dekat kamu dengan target tabungan berikutnya? Yuk cek!",
    tone: "success",
  },
  {
    id: "budget-buddy",
    tag: "Doc",
    tagId: "Doc",
    text: "Staying on budget is cool. Watching your savings grow is cooler!",
    textId: "Sesuai anggaran itu keren. Melihat tabunganmu tumbuh jauh lebih keren!",
    tone: "info",
  },
  {
    id: "rainy-day",
    tag: "Savings Tip",
    tagId: "Tips Tabungan",
    text: "Rainy-day funds start with sunny-day habits. Let's review yours!",
    textId: "Dana darurat dimulai dari kebiasaan baik setiap hari. Yuk tinjau punyamu!",
    tone: "info",
  },
  {
    id: "wallet-sync",
    tag: "Doc",
    tagId: "Doc",
    text: "Your wallets & budgets are talking—wanna see what they saved?",
    textId: "Dompet & anggaranmu lagi ngobrol—mau lihat berapa yang berhasil dihemat?",
    tone: "info",
  },
  {
    id: "streak-energy",
    tag: "Vibe Check",
    tagId: "Cek Tren",
    text: "Keep that spending streak clean and feed your Savings Plan!",
    textId: "Jaga terus rekor hematmu dan isi Rencana Tabunganmu!",
    tone: "success",
  },
  {
    id: "secret-stash",
    tag: "Doc",
    tagId: "Doc",
    text: "Psst... your future vacation fund called. It wants an update!",
    textId: "Psst... dana liburan masa depanmu menelepon. Minta kabar terbaru tuh!",
    tone: "info",
  },
  {
    id: "nerd-mode",
    tag: "Doc",
    tagId: "Doc",
    text: "I crunched the numbers while you budgeted. Wanna see the verdict?",
    textId: "Aku sudah menghitung angkanya selagi kamu mengatur anggaran. Mau lihat hasilnya?",
    tone: "info",
  },
  {
    id: "lock-it-in",
    tag: "Pro Move",
    tagId: "Langkah Jitu",
    text: "Got floating surplus? Lock it in before it sneaks away!",
    textId: "Punya dana sisa menganggur? Amankan sebelum terpakai tanpa sadar!",
    tone: "success",
  },
  {
    id: "tiny-steps",
    tag: "Doc's Note",
    tagId: "Catatan Doc",
    text: "1% better every day beats 100% perfection next month.",
    textId: "1% lebih baik setiap hari mengalahkan 100% sempurna bulan depan.",
    tone: "neutral",
  },
  {
    id: "chart-glow",
    tag: "Goal Check",
    tagId: "Cek Target",
    text: "Let's check if you're ahead or behind your savings curve today!",
    textId: "Yuk cek apakah kurva tabunganmu hari ini lebih cepat atau tertinggal!",
    tone: "info",
  },
  {
    id: "cheerleader",
    tag: "Doc",
    tagId: "Doc",
    text: "Just checking in—you're doing great managing those budgets!",
    textId: "Sekadar menyapa—kamu hebat mengelola anggaran-anggaran itu!",
    tone: "success",
  },
  {
    id: "allocation-hint",
    tag: "Savings Tip",
    tagId: "Tips Tabungan",
    text: "Split your surplus into custom buckets in your Savings Plan!",
    textId: "Bagi surplusmu ke beberapa pos khusus di Rencana Tabungan!",
    tone: "info",
  },
  {
    id: "zero-regrets",
    tag: "Doc's Motto",
    tagId: "Motto Doc",
    text: "Nobody ever regretted having a little extra saved up.",
    textId: "Tidak ada yang pernah menyesal punya tabungan ekstra.",
    tone: "success",
  },
  {
    id: "tap-to-chat",
    tag: "Savings Guide",
    tagId: "Panduan Tabungan",
    text: "Got questions about your savings pace? Come chat with me!",
    textId: "Ada pertanyaan soal laju tabunganmu? Yuk ngobrol denganku!",
    tone: "info",
  },
  {
    id: "budget-win",
    tag: "Doc",
    tagId: "Doc",
    text: "Every dollar you don't overspend is a win for your Savings Plan.",
    textId: "Setiap rupiah yang tidak boros adalah kemenangan bagi Rencana Tabunganmu.",
    tone: "success",
  },
];

const LAST_PRESET_STORAGE_KEY = "moneydocs:doc_last_preset";
const ROTATE_INTERVAL_MS = 7500;

function pickRandomPreset(excludeId?: string | null): DocChatPreset {
  const pool = excludeId
    ? DOC_CHAT_PRESETS.filter((p) => p.id !== excludeId)
    : DOC_CHAT_PRESETS;
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx] ?? DOC_CHAT_PRESETS[0];
}

interface DocSavingsFloatProps {
  /** Hide temporarily during modals or onboarding tours so it doesn't compete for attention */
  hidden?: boolean;
}

/**
 * Playful floating "Doc" (Savings Guide) mini-widget in the bottom-right corner
 * of the Budgets page. Pops out varied preset chat bubbles over time and
 * redirects the user to `/account/savings-plan`.
 */
export default function DocSavingsFloat({ hidden = false }: DocSavingsFloatProps) {
  const { language, tr } = useLanguage();
  const prefersReducedMotion = useReducedMotion();
  const [preset, setPreset] = useState<DocChatPreset>(() => DOC_CHAT_PRESETS[0]);
  const [bubbleVisible, setBubbleVisible] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const currentIdRef = useRef<string>(DOC_CHAT_PRESETS[0].id);

  // Pick a fresh random preset shortly after mount (different from previous visit)
  // without triggering synchronous setState-in-effect or SSR hydration mismatch.
  useEffect(() => {
    let lastId: string | null = null;
    try {
      lastId = sessionStorage.getItem(LAST_PRESET_STORAGE_KEY);
    } catch {
      // ignore storage access errors
    }
    const timer = window.setTimeout(() => {
      const initial = pickRandomPreset(lastId);
      currentIdRef.current = initial.id;
      setPreset(initial);
      try {
        sessionStorage.setItem(LAST_PRESET_STORAGE_KEY, initial.id);
      } catch {
        // ignore
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, []);

  const rotatePreset = useCallback(() => {
    const next = pickRandomPreset(currentIdRef.current);
    currentIdRef.current = next.id;
    setPreset(next);
    try {
      sessionStorage.setItem(LAST_PRESET_STORAGE_KEY, next.id);
    } catch {
      // ignore
    }
  }, []);

  // Periodically swap Doc's chat bubble so it varies over time
  useEffect(() => {
    if (hidden || !bubbleVisible || isPaused) return;
    const timer = window.setInterval(rotatePreset, ROTATE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [hidden, bubbleVisible, isPaused, rotatePreset]);

  if (hidden) return null;

  return (
    <div
      className="fixed right-4 sm:right-6 bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] z-40 flex flex-col items-end gap-2 pointer-events-none"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={() => setIsPaused(false)}
    >
      {/* ── Pop-out Chat Bubble ───────────────────────────────────────────── */}
      <AnimatePresence mode="wait">
        {bubbleVisible && (
          <motion.div
            key={preset.id}
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.86, y: 8 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 1, scale: 1, y: 0 }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.9, y: 4 }
            }
            transition={{
              type: "spring",
              stiffness: 420,
              damping: 26,
              mass: 0.75,
            }}
            style={{ transformOrigin: "bottom right" }}
            className="pointer-events-auto relative max-w-[218px] sm:max-w-[244px]"
          >
            <div
              className="relative rounded-2xl rounded-br-sm bg-[#161820]/95 backdrop-blur-xl border shadow-2xl pr-7 pl-3 py-2.5"
              style={{
                borderColor: "var(--color-primary-border)",
                boxShadow:
                  "0 12px 28px -6px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(255,255,255,0.04)",
              }}
            >
              {/* Dismiss bubble button */}
              <button
                type="button"
                onClick={() => setBubbleVisible(false)}
                aria-label={tr("Hide Doc chat bubble", "Sembunyikan gelembung obrolan Doc")}
                className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-200 hover:bg-white/10 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
              >
                <X className="w-3 h-3" />
              </button>

              <Link
                href="/account/savings-plan"
                className="block group focus-visible:outline-none"
              >
                <div className="flex items-center gap-1.5 mb-0.5">
                  <Sparkles
                    className="w-3 h-3 shrink-0"
                    style={{ color: "var(--color-primary-light)" }}
                    aria-hidden="true"
                  />
                  <span
                    className="text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: "var(--color-primary-light)" }}
                  >
                    {language === "id" ? preset.tagId : preset.tag}
                  </span>
                </div>
                <p className="text-[11.5px] leading-snug text-slate-200 group-hover:text-white transition-colors font-medium">
                  {language === "id" ? preset.textId : preset.text}
                </p>
              </Link>

              {/* Speech bubble tail pointing down-right toward Doc */}
              <div
                aria-hidden="true"
                className="absolute -bottom-[6px] right-4 w-3 h-3 rotate-45 bg-[#161820] border-r border-b"
                style={{ borderColor: "var(--color-primary-border)" }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Mini Floating Doc + Savings Plan Trigger ──────────────────────── */}
      <motion.div
        className="pointer-events-auto relative"
        animate={
          prefersReducedMotion
            ? undefined
            : { y: [0, -3, 0] }
        }
        transition={
          prefersReducedMotion
            ? undefined
            : {
                duration: 3.2,
                repeat: Infinity,
                ease: "easeInOut",
              }
        }
      >
        <Link
          href="/account/savings-plan"
          aria-label={tr("Open Savings Plan — Ask Doc", "Buka Rencana Tabungan — Tanya Doc")}
          className="group relative flex items-center justify-center w-13 h-13 rounded-2xl bg-[#14161d]/95 backdrop-blur-xl border shadow-2xl transition-all duration-150 hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-white focus-visible:outline-offset-2"
          style={{
            borderColor: "var(--color-primary-border)",
            boxShadow:
              "0 10px 26px -4px var(--color-primary-glow, rgba(16,185,129,0.35)), 0 6px 16px -4px rgba(0,0,0,0.65)",
          }}
        >
          <DocAvatar
            tone={preset.tone ?? "info"}
            className="w-10 h-10 rounded-xl transition-transform duration-200 group-hover:rotate-[-4deg]"
            svgClassName="w-7 h-7"
          />

          {/* Mini Savings Plan PiggyBank badge */}
          <span
            aria-hidden="true"
            className="absolute -top-1.5 -left-1.5 w-6 h-6 rounded-full flex items-center justify-center border-2 border-[#0c0d10] shadow-md transition-transform duration-200 group-hover:scale-110"
            style={{
              backgroundColor: "var(--color-primary)",
              color: "#ffffff",
            }}
          >
            <PiggyBank className="w-3.5 h-3.5" />
          </span>

          {/* Subtle live chat dot when bubble is hidden */}
          {!bubbleVisible && (
            <span
              aria-hidden="true"
              className="absolute -top-1 -right-1 w-3 h-3 rounded-full border-2 border-[#0c0d10]"
              style={{ backgroundColor: "var(--color-primary-light)" }}
            />
          )}
        </Link>
      </motion.div>
    </div>
  );
}
