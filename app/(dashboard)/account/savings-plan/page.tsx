"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import SavingsPlanView from "@/components/admin/savings/SavingsPlanView";
import { getCache, setCache, invalidateCache, CACHE_KEYS, CACHE_TTL } from "@/lib/clientCache";
import type { WalletOption } from "@/components/admin/savings/SavingsPlanTypes";

export default function SavingsPlanPage() {
  const [wallets, setWallets] = useState<WalletOption[]>(() => {
    if (typeof window !== "undefined") {
      const cached = getCache<WalletOption[]>(CACHE_KEYS.WALLETS);
      if (cached && Array.isArray(cached)) return cached;
    }
    return [];
  });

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

  return (
    <div className="px-4 pt-3 pb-nav-safe max-w-lg md:max-w-2xl lg:max-w-3xl mx-auto space-y-4">
      {/* ── Top Bar with Back Arrow & Title ────────────────────────────── */}
      <div className="flex items-center justify-between py-1">
        <Link
          href="/account"
          className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer"
          title="Back to Account"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <h1 className="text-white text-lg font-bold tracking-tight">Savings Plan</h1>
        <div className="w-9" />
      </div>

      <SavingsPlanView wallets={wallets} onWalletsRefresh={handleWalletsRefresh} />
    </div>
  );
}
