"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Eye, EyeOff, HelpCircle } from "lucide-react";
import {
  CURRENCY_INFO,
  formatMoney,
  getCurrencySymbol,
  type SupportedCurrency,
} from "@/lib/currency";
import { useLanguage } from "@/context/LanguageContext";
import type { TotalBalanceHistory, BalanceHistoryPoint } from "@/lib/balanceHistory";

const TotalBalanceAreaChart = dynamic(
  () => import("@/components/admin/TotalBalanceAreaChart"),
  {
    ssr: false,
    loading: () => (
      <div className="h-[116px] w-full rounded-xl bg-white/[0.02] border border-white/[0.04] animate-pulse" />
    ),
  }
);

type TimeRangeKey = "1M" | "3M" | "1Y" | "ALL";

const RANGE_OPTIONS: { key: TimeRangeKey; days: number | null }[] = [
  { key: "1M", days: 30 },
  { key: "3M", days: 90 },
  { key: "1Y", days: 365 },
  { key: "ALL", days: null },
];

const DAY_MS = 24 * 60 * 60 * 1000;

function getCurrencyDecimals(currencyCode: string): number {
  const upper = (currencyCode || "IDR").toUpperCase();
  const normalized = upper === "NTD" ? "TWD" : upper;
  return CURRENCY_INFO[normalized as SupportedCurrency]?.decimals ?? 2;
}

function roundToCurrency(value: number, decimals: number): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, decimals);
  const rounded = Math.round(value * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function formatCompactDelta(absAmount: number, currencyCode: string): string {
  const symbol = getCurrencySymbol(currencyCode);
  if (absAmount >= 1_000_000_000) {
    return `${symbol} ${(absAmount / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}B`;
  }
  if (absAmount >= 1_000_000) {
    return `${symbol} ${(absAmount / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (absAmount >= 10_000) {
    return `${symbol} ${(absAmount / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return formatMoney(absAmount, currencyCode);
}

interface TotalBalanceCardProps {
  totalBalanceConverted: number;
  globalCurrency: string;
  history: TotalBalanceHistory;
  hideBalance: boolean;
  onToggleHideBalance: () => void;
}

export default function TotalBalanceCard({
  totalBalanceConverted,
  globalCurrency,
  history,
  hideBalance,
  onToggleHideBalance,
}: TotalBalanceCardProps) {
  const { language, tr } = useLanguage();
  const [range, setRange] = useState<TimeRangeKey>("ALL");
  const [scrubIndex, setScrubIndex] = useState<number | null>(null);
  const [showTooltip, setShowTooltip] = useState(false);

  const locale = language === "id" ? "id-ID" : "en-GB";

  const { visiblePoints, minT, maxT, rangeLabel } = useMemo(() => {
    const all = history.points;
    if (all.length === 0) {
      return {
        visiblePoints: [] as BalanceHistoryPoint[],
        minT: 0,
        maxT: 1,
        rangeLabel: tr("No history yet", "Belum ada riwayat"),
      };
    }

    const latest = all[all.length - 1];
    const earliest = all[0];
    const option = RANGE_OPTIONS.find((r) => r.key === range);

    let sliced: BalanceHistoryPoint[];
    let label: string;

    if (!option || option.days === null) {
      sliced = all;
      const startDate = new Date(earliest.t);
      const isSameMonthAndYear =
        startDate.getMonth() === new Date(latest.t).getMonth() &&
        startDate.getFullYear() === new Date(latest.t).getFullYear();

      const formattedStart = startDate.toLocaleDateString(locale, {
        month: "short",
        year: "numeric",
      });
      label = isSameMonthAndYear
        ? tr("All time", "Sepanjang waktu")
        : tr(`Since ${formattedStart}`, `Sejak ${formattedStart}`);
    } else {
      const latestDate = new Date(latest.t);
      const cutoff =
        new Date(
          latestDate.getFullYear(),
          latestDate.getMonth(),
          latestDate.getDate()
        ).getTime() -
        option.days * DAY_MS;

      if (earliest.t >= cutoff) {
        sliced = all;
      } else {
        // Carry forward the last known balance at or before the cutoff so the curve starts accurately.
        let anchorBalance = earliest.balance;
        for (const pt of all) {
          if (pt.t <= cutoff) {
            anchorBalance = pt.balance;
          } else {
            break;
          }
        }
        const afterCutoff = all.filter((pt) => pt.t > cutoff);
        sliced = [{ t: cutoff, balance: anchorBalance }, ...afterCutoff];
      }

      if (range === "1M") {
        label = tr("Last 30 days", "30 hari terakhir");
      } else if (range === "3M") {
        label = tr("Last 3 months", "3 bulan terakhir");
      } else {
        label = tr("Last 1 year", "1 tahun terakhir");
      }
    }

    const safeMinT = sliced[0]?.t ?? 0;
    const safeMaxT = sliced[sliced.length - 1]?.t ?? safeMinT + 1;

    return {
      visiblePoints: sliced,
      minT: safeMinT,
      maxT: safeMaxT,
      rangeLabel: label,
    };
  }, [history.points, range, locale, tr]);

  const activePoint =
    scrubIndex !== null && visiblePoints[scrubIndex]
      ? visiblePoints[scrubIndex]
      : null;

  const currencyDecimals = getCurrencyDecimals(globalCurrency);
  const displayedBalance = activePoint ? activePoint.balance : totalBalanceConverted;
  const startBalance = visiblePoints[0]?.balance ?? displayedBalance;
  const netDelta = roundToCurrency(displayedBalance - startBalance, currencyDecimals);
  const pctDelta =
    startBalance > 0 ? (netDelta / startBalance) * 100 : null;

  const isPositive = netDelta > 0;
  const isNegative = netDelta < 0;
  const absDelta = Math.abs(netDelta);
  const deltaSign = isPositive ? "+" : isNegative ? "-" : "";
  const fullDeltaText = `${deltaSign}${formatMoney(absDelta, globalCurrency)}`;
  const compactDeltaText = `${deltaSign}${formatCompactDelta(absDelta, globalCurrency)}`;
  const showPct = pctDelta !== null && Math.abs(pctDelta) >= 0.1;
  const fullPctText = showPct
    ? `(${isPositive ? "+" : ""}${
        Math.abs(pctDelta) >= 100 ? Math.round(pctDelta) : pctDelta.toFixed(1)
      }%)`
    : null;
  const badgePctText = showPct
    ? Math.abs(pctDelta) > 999
      ? isPositive
        ? "(>+999%)"
        : "(<-999%)"
      : fullPctText
    : null;
  const fullDeltaTitle = `${isPositive ? "↗" : isNegative ? "↘" : "—"} ${fullDeltaText}${
    fullPctText ? ` ${fullPctText}` : ""
  }`;

  const walletCount = history.includedWalletCount;
  const excludedCount = history.excludedWalletCount;

  const subtitleText = useMemo(() => {
    if (activePoint) {
      const ptDate = new Date(activePoint.t);
      const isLast = scrubIndex === visiblePoints.length - 1;
      const tags: string[] = [];
      if (activePoint.hasAdjustment) tags.push(tr("Adjusted", "Disesuaikan"));
      if (activePoint.hasWalletAdded) tags.push(tr("Wallet added", "Dompet ditambah"));
      if (activePoint.hasWalletDeleted) tags.push(tr("Wallet deleted", "Dompet dihapus"));

      if (isLast) {
        if (tags.length > 0) {
          return `${tr("Today", "Hari ini")} · ${tags.join(" · ")}`;
        }
        return tr("Today · Live balance", "Hari ini · Saldo saat ini");
      }

      const dateStr = ptDate.toLocaleDateString(locale, {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
      return tags.length > 0 ? `${dateStr} · ${tags.join(" · ")}` : dateStr;
    }

    if (walletCount === 0) {
      return visiblePoints.length >= 2
        ? tr(`No active wallets · ${globalCurrency}`, `Tidak ada dompet aktif · ${globalCurrency}`)
        : tr("No included wallets", "Belum ada dompet termasuk");
    }
    if (language === "id") {
      return `Dari ${walletCount} dompet · ${globalCurrency}`;
    }
    return `Across ${walletCount} ${walletCount === 1 ? "wallet" : "wallets"} · ${globalCurrency}`;
  }, [activePoint, scrubIndex, visiblePoints.length, walletCount, language, locale, globalCurrency, tr]);

  const handleRangeChange = (next: TimeRangeKey) => {
    setRange(next);
    setScrubIndex(null);
  };

  return (
    <section
      aria-label={tr("Total Balance", "Total Saldo")}
      className="money-card p-5 bg-[#141519] border border-white/8 rounded-3xl shadow-xl relative overflow-hidden"
    >
      {/* Subtle ambient accent glow in top-right (no icons, logos, or illustrations) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -right-16 w-44 h-44 rounded-full blur-3xl opacity-60"
        style={{ background: "var(--color-primary-subtle)" }}
      />

      <div className="relative space-y-3.5 @container">
        {/* Card top row: label + info + privacy toggle */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
              {tr("TOTAL BALANCE", "TOTAL SALDO")}
            </span>
            <button
              type="button"
              onClick={() => setShowTooltip((v) => !v)}
              aria-expanded={showTooltip}
              aria-label={tr("How total balance is calculated", "Cara menghitung total saldo")}
              className="text-slate-500 hover:text-slate-200 transition-colors cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleHideBalance}
            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white transition-colors cursor-pointer"
            aria-label={
              hideBalance
                ? tr("Show balance", "Tampilkan saldo")
                : tr("Hide balance", "Sembunyikan saldo")
            }
          >
            {hideBalance ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>

        {/* Hero balance figure */}
        <div className="space-y-1.5">
          <p className="text-white font-extrabold text-[30px] sm:text-[34px] leading-none tracking-tight tabular-nums">
            {hideBalance
              ? "••••••"
              : `≈ ${formatMoney(displayedBalance, globalCurrency)}`}
          </p>

          <div className="flex items-center justify-between gap-2 flex-nowrap min-w-0 min-h-[22px] pt-0.5">
            <p
              title={subtitleText}
              className="min-w-0 flex-1 text-[11px] sm:text-xs text-slate-400 font-medium truncate"
            >
              {subtitleText}
            </p>

            {visiblePoints.length >= 2 && (
              <span
                title={hideBalance ? undefined : fullDeltaTitle}
                className={`inline-flex items-center gap-0.5 sm:gap-1 px-1.5 sm:px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] leading-tight font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                  hideBalance
                    ? "bg-white/5 text-slate-400"
                    : isPositive
                    ? "bg-emerald-500/12 text-emerald-400 border border-emerald-500/20"
                    : isNegative
                    ? "bg-red-500/12 text-red-400 border border-red-500/20"
                    : "bg-white/6 text-slate-400 border border-white/8"
                }`}
              >
                {hideBalance ? (
                  "••••"
                ) : (
                  <>
                    <span>{isPositive ? "↗" : isNegative ? "↘" : "—"}</span>
                    <span className="hidden @[360px]:inline">{fullDeltaText}</span>
                    <span className="@[360px]:hidden">{compactDeltaText}</span>
                    {badgePctText && (
                      <span className="opacity-80">{badgePctText}</span>
                    )}
                  </>
                )}
              </span>
            )}
          </div>
        </div>

        {/* Optional info explainer */}
        {showTooltip && (
          <div className="p-3 rounded-2xl bg-[#1a1c22] border border-white/10 text-[11px] text-slate-300 leading-relaxed animate-fade-in space-y-1.5">
            <p>
              {language === "id"
                ? `Menjumlahkan semua dompet yang tidak dikecualikan dalam ${globalCurrency}${
                    excludedCount > 0
                      ? ` (${excludedCount} dompet yang dikecualikan tidak dihitung)`
                      : ""
                  }.`
                : `Sums only wallets not excluded from total, converted into ${globalCurrency}${
                    excludedCount > 0
                      ? ` (${excludedCount} excluded ${
                          excludedCount === 1 ? "wallet is" : "wallets are"
                        } hidden)`
                      : ""
                  }.`}
            </p>
            <p className="text-slate-400">
              {tr(
                "The chart starts from your real current balance and walks backward through transactions, balance adjustments, and transfers—recovering your opening balance without ghost transactions.",
                "Grafik dimulai dari saldo aktual Anda saat ini lalu mundur melalui transaksi, penyesuaian saldo, dan transfer—memulihkan saldo awal tanpa transaksi palsu."
              )}
            </p>
          </div>
        )}

        {/* History area chart */}
        <div className="pt-1">
          {visiblePoints.length >= 2 ? (
            <TotalBalanceAreaChart
              data={visiblePoints}
              minT={minT}
              maxT={maxT}
              hideBalance={hideBalance}
              onScrub={setScrubIndex}
              scrubIndex={scrubIndex}
            />
          ) : (
            <div className="h-[72px] w-full flex items-center justify-center rounded-2xl bg-[#1b1c22] border border-dashed border-white/10 text-xs text-slate-500">
              {walletCount === 0
                ? tr(
                    "Include a wallet to track balance history",
                    "Sertakan dompet untuk melacak riwayat saldo"
                  )
                : tr(
                    "Balance history will appear here",
                    "Riwayat saldo akan muncul di sini"
                  )}
            </div>
          )}
        </div>

        {/* Footer: compact range selector + span label */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/6">
          <div className="flex items-center gap-1" role="group" aria-label={tr("Chart range", "Rentang grafik")}>
            {RANGE_OPTIONS.map((opt) => {
              const active = range === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => handleRangeChange(opt.key)}
                  aria-pressed={active}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold tracking-wide transition-colors cursor-pointer ${
                    active
                      ? "bg-white/12 text-white border border-white/12"
                      : "text-slate-500 hover:text-slate-300 border border-transparent"
                  }`}
                >
                  {opt.key}
                </button>
              );
            })}
          </div>

          <span className="text-[11px] font-medium text-slate-500 truncate">
            {rangeLabel}
          </span>
        </div>
      </div>
    </section>
  );
}
