"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { ArrowLeft, HelpCircle } from "lucide-react";
import SavingsPlanView from "@/components/admin/savings/SavingsPlanView";
import ConfettiEffect from "@/components/transactions/ConfettiEffect";
import { getCache, setCache, invalidateCache, CACHE_KEYS, CACHE_TTL } from "@/lib/clientCache";
import { useLanguage } from "@/context/LanguageContext";
import type { WalletOption } from "@/components/admin/savings/SavingsPlanTypes";

const TOUR_STORAGE_KEY = "moneydocs_savings_tour_done";

export default function SavingsPlanPage() {
  const { tr } = useLanguage();
  const [wallets, setWallets] = useState<WalletOption[]>(() => {
    if (typeof window !== "undefined") {
      const cached = getCache<WalletOption[]>(CACHE_KEYS.WALLETS);
      if (cached && Array.isArray(cached)) return cached;
    }
    return [];
  });
  const [isTourOpen, setIsTourOpen] = useState(false);
  const [hasCompletedTour, setHasCompletedTour] = useState(true);
  const [showCelebration, setShowCelebration] = useState(false);
  const [showCelebrationToast, setShowCelebrationToast] = useState(false);
  const celebrationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setHasCompletedTour(localStorage.getItem(TOUR_STORAGE_KEY) === "1");
    }
    return () => {
      if (celebrationTimerRef.current) {
        clearTimeout(celebrationTimerRef.current);
      }
    };
  }, []);

  const fetchWallets = useCallback(() => {
    fetch("/api/finance/wallets")
      .then((r) => r.json())
      .then((walletData) => {
        const fresh = walletData.wallets ?? [];
        setWallets(fresh);
        if (fresh.length > 0) {
          setCache(CACHE_KEYS.WALLETS, fresh, CACHE_TTL.WALLETS);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetchWallets();
  }, [fetchWallets]);

  const handleWalletsRefresh = () => {
    invalidateCache(CACHE_KEYS.WALLETS);
    fetchWallets();
  };

  const handleTourComplete = useCallback(() => {
    setHasCompletedTour(true);
    try {
      localStorage.setItem(TOUR_STORAGE_KEY, "1");
    } catch {}
    setShowCelebration(true);
    setShowCelebrationToast(true);
    if (celebrationTimerRef.current) {
      clearTimeout(celebrationTimerRef.current);
    }
    celebrationTimerRef.current = setTimeout(() => {
      setShowCelebrationToast(false);
    }, 5000);
  }, []);

  return (
    <div className="px-4 pt-3 pb-nav-safe max-w-lg mx-auto space-y-4">
      {/* ── Top Bar with Back Arrow, Title & Interactive Tour Button ──────── */}
      <div className="flex items-center justify-between py-1">
        <Link
          href="/account"
          className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer"
          title={tr("Back to Account", "Kembali ke Akun")}
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <h1 className="text-white text-lg font-bold tracking-tight">
          {tr("Savings Plan", "Rencana Tabungan")}
        </h1>
        <button
          type="button"
          onClick={() => setIsTourOpen(true)}
          className="relative w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white transition-colors cursor-pointer group"
          title={tr("Interactive Tour & Guide", "Tur & Panduan Interaktif")}
          aria-label={tr("Start Savings Plan guide tour", "Mulai panduan Rencana Tabungan")}
        >
          <HelpCircle className="w-5 h-5 transition-transform duration-200 group-hover:scale-110" />
          {!hasCompletedTour && (
            <span className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5 pointer-events-none">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--color-primary-light,#34d399)] opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[var(--color-primary,#10b981)]" />
            </span>
          )}
        </button>
      </div>

      <SavingsPlanView
        wallets={wallets}
        onWalletsRefresh={handleWalletsRefresh}
        isTourOpen={isTourOpen}
        onTourClose={() => setIsTourOpen(false)}
        onTourComplete={handleTourComplete}
      />

      {/* Celebratory Confetti */}
      {showCelebration && (
        <ConfettiEffect
          duration={3800}
          particleCount={140}
          onComplete={() => setShowCelebration(false)}
        />
      )}

      {/* "You're all set!" Toast Banner */}
      {showCelebrationToast && (
        <div
          className="fixed top-[calc(1.5rem+env(safe-area-inset-top,0px))] left-1/2 -translate-x-1/2 z-[80] w-[calc(100vw-32px)] max-w-md sm:w-auto flex items-center gap-3.5 px-4 sm:px-5 py-3 rounded-2xl bg-[#1a1c24]/95 border border-[var(--color-primary-border)] text-[var(--color-primary-light)] shadow-2xl backdrop-blur-xl animate-in fade-in slide-in-from-top duration-300"
          style={{
            boxShadow: "0 12px 30px -6px var(--color-primary-glow, rgba(0,0,0,0.5))",
          }}
        >
          <div className="w-9 h-9 rounded-full bg-[var(--color-primary-subtle)] border border-[var(--color-primary-border)] flex-shrink-0 flex items-center justify-center text-base">
            🎉
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs sm:text-sm font-bold text-white tracking-wide">
              {tr("You're all set! Guide Complete", "Semua siap! Panduan Selesai")}
            </p>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
              {tr("Tap the ", "Ketuk ikon ")}
              <span className="text-[var(--color-primary-light)] font-semibold">?</span>
              {tr(" icon anytime if you need a refresher.", " kapan saja jika butuh panduan ulang.")}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
