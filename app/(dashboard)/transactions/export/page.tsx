"use client";

import { useState, useEffect, useMemo, useRef, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  FileSpreadsheet,
  Download,
  Globe,
  ChevronDown,
  Check,
  Calendar,
  Filter,
  ArrowRightLeft,
  AlertCircle,
  Loader2,
  TrendingUp,
  TrendingDown,
  Wallet as WalletIcon,
} from "lucide-react";
import { useWalletContext } from "@/hooks/useWalletContext";
import { useToast } from "@/components/ui/Toast";
import WalletTypeIcon from "@/components/ui/WalletTypeIcon";
import CurrencyFlag from "@/components/admin/CurrencyFlag";
import CurrencyPickerModal from "@/components/admin/CurrencyPickerModal";
import CategoryIcon from "@/components/ui/CategoryIcon";
import PageLoading from "@/components/ui/PageLoading";
import { CustomDatePicker } from "@/components/ui/AppIcons";
import {
  CURRENCY_INFO,
  SupportedCurrency,
  formatMoney,
  getCurrencyDisplayCode,
} from "@/lib/currency";
import { CATEGORIES_TREE } from "@/lib/categories";
import {
  getWeekRange,
  getMonthRange,
  getQuarterRange,
  getYearRange,
} from "@/lib/budgetUtils";

type PresetRangeKey =
  | "THIS_WEEK"
  | "THIS_MONTH"
  | "LAST_MONTH"
  | "THIS_QUARTER"
  | "THIS_YEAR"
  | "ALL_TIME"
  | "CUSTOM";

interface PreviewTransaction {
  _id: string;
  date: string;
  type: "EXPENSE" | "INCOME" | "DEBT";
  title: string;
  category: string;
  subCategory?: string;
  categoryDisplay: string;
  walletName: string;
  amount: number;
  currency: string;
  convertedAmount: number;
  targetCurrency: string;
}

interface PreviewResponse {
  summary: {
    count: number;
    inflow: number;
    outflow: number;
    net: number;
    currency: string;
    isMixedCurrencyWithoutConversion: boolean;
  };
  walletLabel: string;
  sampleTransactions: PreviewTransaction[];
}

function toLocalDateInput(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatReadableDate(d: Date): string {
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function ExportTransactionsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { wallets } = useWalletContext();

  const [userBaseCurrency, setUserBaseCurrency] = useState("IDR");
  const [selectedWalletId, setSelectedWalletId] = useState<string>("");
  const [walletDropdownOpen, setWalletDropdownOpen] = useState(false);
  const walletDropdownRef = useRef<HTMLDivElement>(null);

  // Time range state
  const [rangePreset, setRangePreset] = useState<PresetRangeKey>("THIS_MONTH");
  const [customStart, setCustomStart] = useState<string>(() => {
    const { startDate } = getMonthRange(new Date());
    return toLocalDateInput(startDate);
  });
  const [customEnd, setCustomEnd] = useState<string>(() => {
    const { endDate } = getMonthRange(new Date());
    return toLocalDateInput(endDate);
  });

  // Additional filters & currency conversion
  const [typeFilter, setTypeFilter] = useState<"ALL" | "EXPENSE" | "INCOME" | "DEBT">("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [convertEnabled, setConvertEnabled] = useState<boolean>(false);
  const [targetCurrency, setTargetCurrency] = useState<string>("IDR");
  const [isCurrencyModalOpen, setIsCurrencyModalOpen] = useState(false);

  // Preview & export state
  const [previewData, setPreviewData] = useState<PreviewResponse | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  // Fetch user baseCurrency once
  useEffect(() => {
    let ignore = false;
    fetch("/api/finance/user")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!ignore && data?.user?.baseCurrency) {
          setUserBaseCurrency(data.user.baseCurrency);
          setTargetCurrency(data.user.baseCurrency);
        }
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, []);

  // Pre-select default wallet (or query param walletId if valid) once wallets load
  useEffect(() => {
    if (selectedWalletId) return;
    const paramWalletId = searchParams.get("walletId");
    if (paramWalletId === "ALL") {
      setSelectedWalletId("ALL");
      return;
    }
    if (wallets.length > 0) {
      if (paramWalletId && wallets.some((w) => w._id === paramWalletId)) {
        setSelectedWalletId(paramWalletId);
        return;
      }
      const defaultWallet = wallets.find((w) => w.isDefault) ?? wallets[0];
      setSelectedWalletId(defaultWallet._id);
    }
  }, [wallets, searchParams, selectedWalletId]);

  // Close wallet dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        walletDropdownRef.current &&
        !walletDropdownRef.current.contains(e.target as Node)
      ) {
        setWalletDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Reset category filter if type filter changes and category doesn't match type
  useEffect(() => {
    if (typeFilter === "ALL" || categoryFilter === "ALL") return;
    const cat = CATEGORIES_TREE.find((c) => c.id === categoryFilter);
    if (cat && cat.type !== typeFilter) {
      setCategoryFilter("ALL");
    }
  }, [typeFilter, categoryFilter]);

  const availableCategories = useMemo(() => {
    if (typeFilter === "ALL") return CATEGORIES_TREE;
    return CATEGORIES_TREE.filter((c) => c.type === typeFilter);
  }, [typeFilter]);

  // Compute resolved dateFrom, dateTo, label, and validation error
  const dateConfig = useMemo(() => {
    const now = new Date();
    if (rangePreset === "ALL_TIME") {
      return {
        dateFrom: "",
        dateTo: "",
        label: "All Time",
        error: null as string | null,
      };
    }
    if (rangePreset === "THIS_WEEK") {
      const { startDate, endDate } = getWeekRange(now);
      return {
        dateFrom: toLocalDateInput(startDate),
        dateTo: toLocalDateInput(endDate),
        label: `This Week (${formatReadableDate(startDate)} – ${formatReadableDate(endDate)})`,
        error: null,
      };
    }
    if (rangePreset === "THIS_MONTH") {
      const { startDate, endDate } = getMonthRange(now);
      return {
        dateFrom: toLocalDateInput(startDate),
        dateTo: toLocalDateInput(endDate),
        label: `This Month (${now.toLocaleDateString("en-US", { month: "long", year: "numeric" })})`,
        error: null,
      };
    }
    if (rangePreset === "LAST_MONTH") {
      const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const { startDate, endDate } = getMonthRange(lastMonth);
      return {
        dateFrom: toLocalDateInput(startDate),
        dateTo: toLocalDateInput(endDate),
        label: `Last Month (${lastMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" })})`,
        error: null,
      };
    }
    if (rangePreset === "THIS_QUARTER") {
      const { startDate, endDate } = getQuarterRange(now);
      const q = Math.floor(now.getMonth() / 3) + 1;
      return {
        dateFrom: toLocalDateInput(startDate),
        dateTo: toLocalDateInput(endDate),
        label: `Q${q} ${now.getFullYear()} (${formatReadableDate(startDate)} – ${formatReadableDate(endDate)})`,
        error: null,
      };
    }
    if (rangePreset === "THIS_YEAR") {
      const { startDate, endDate } = getYearRange(now);
      return {
        dateFrom: toLocalDateInput(startDate),
        dateTo: toLocalDateInput(endDate),
        label: `This Year (${now.getFullYear()})`,
        error: null,
      };
    }

    // CUSTOM
    if (!customStart || !customEnd) {
      return {
        dateFrom: customStart,
        dateTo: customEnd,
        label: "Custom Range",
        error: "Please select both a start date and an end date.",
      };
    }
    if (customStart > customEnd) {
      return {
        dateFrom: customStart,
        dateTo: customEnd,
        label: "Custom Range",
        error: "End date must be on or after start date.",
      };
    }
    const s = new Date(customStart + "T00:00:00");
    const e = new Date(customEnd + "T00:00:00");
    return {
      dateFrom: customStart,
      dateTo: customEnd,
      label: `${formatReadableDate(s)} – ${formatReadableDate(e)}`,
      error: null,
    };
  }, [rangePreset, customStart, customEnd]);

  const activeWalletId = selectedWalletId || "ALL";
  const selectedWallet = wallets.find((w) => w._id === activeWalletId);

  const buildQueryParams = (mode: "preview" | "download") => {
    const params = new URLSearchParams();
    params.set("mode", mode);
    params.set("walletId", activeWalletId);
    if (dateConfig.dateFrom) params.set("dateFrom", dateConfig.dateFrom);
    if (dateConfig.dateTo) params.set("dateTo", dateConfig.dateTo);
    params.set("dateRangeLabel", dateConfig.label);
    params.set("type", typeFilter);
    params.set("category", categoryFilter);
    params.set("convert", convertEnabled ? "1" : "0");
    params.set("targetCurrency", targetCurrency);
    return params.toString();
  };

  // Live preview fetch
  useEffect(() => {
    if (!selectedWalletId && wallets.length > 0) return;
    if (dateConfig.error) {
      setPreviewData(null);
      setPreviewError(null);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setPreviewLoading(true);
      setPreviewError(null);
      try {
        const res = await fetch(
          `/api/finance/transactions/export?${buildQueryParams("preview")}`,
          { signal: controller.signal }
        );
        const data = await res.json();
        if (!res.ok) {
          setPreviewError(data.error || "Failed to load preview.");
          setPreviewData(null);
        } else {
          setPreviewData(data);
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setPreviewError("Unable to load transaction preview.");
        }
      } finally {
        setPreviewLoading(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeWalletId,
    selectedWalletId,
    wallets.length,
    dateConfig.dateFrom,
    dateConfig.dateTo,
    dateConfig.error,
    typeFilter,
    categoryFilter,
    convertEnabled,
    targetCurrency,
  ]);

  const handleExport = async () => {
    if (dateConfig.error || isExporting) return;
    if (!previewData || previewData.summary.count === 0) {
      toast("No transactions match your selected filters.", "error");
      return;
    }

    setIsExporting(true);
    try {
      const res = await fetch(
        `/api/finance/transactions/export?${buildQueryParams("download")}`
      );
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Export failed");
      }

      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") || "";
      const match = disposition.match(/filename="([^"]+)"/);
      const filename = match?.[1] || `moneydocs-export-${toLocalDateInput(new Date())}.xlsx`;

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      toast(`Exported ${previewData.summary.count} transactions to Excel`, "success");
    } catch (err) {
      toast((err as Error).message || "Failed to export Excel file", "error");
    } finally {
      setIsExporting(false);
    }
  };

  const targetCurrencyMeta = CURRENCY_INFO[targetCurrency as SupportedCurrency] || {
    symbol: targetCurrency,
    flag: "🌐",
    name: targetCurrency,
    displayCode: targetCurrency,
  };

  const summary = previewData?.summary;
  const canExport =
    !dateConfig.error &&
    !previewLoading &&
    !isExporting &&
    Boolean(summary && summary.count > 0);

  return (
    <div className="px-4 pt-3 pb-12 max-w-lg lg:max-w-4xl mx-auto space-y-5">
      {/* ── Top Bar ─────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between py-1">
        <button
          type="button"
          onClick={() => router.back()}
          className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer"
          aria-label="Go back"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="w-5 h-5 text-[var(--color-primary-light)]" />
          <h1 className="text-white text-lg font-bold tracking-tight">
            Export to Excel
          </h1>
        </div>
        <div className="w-9" />
      </div>

      {/* ── Main Responsive Grid ────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Configuration Controls */}
        <div className="lg:col-span-7 space-y-4">
          {/* 1. Wallet Selector Card */}
          <div className="money-card bg-[#141519] border border-white/8 rounded-3xl p-4 sm:p-5 space-y-3 shadow-lg">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <WalletIcon className="w-4 h-4 text-[var(--color-primary-light)]" />
                <h2 className="text-white text-sm font-bold">Select Wallet</h2>
              </div>
              {selectedWallet?.isDefault && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--color-primary-subtle)] text-[var(--color-primary-light)] border border-[var(--color-primary-border)]">
                  Default
                </span>
              )}
            </div>

            <div className="relative" ref={walletDropdownRef}>
              <button
                type="button"
                onClick={() => setWalletDropdownOpen((v) => !v)}
                className="w-full flex items-center justify-between px-4 py-3 rounded-2xl bg-[#1b1d24] border border-white/10 hover:border-white/20 transition-all cursor-pointer text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {activeWalletId === "ALL" ? (
                    <div className="w-8 h-8 rounded-xl bg-[var(--color-primary-subtle)] flex items-center justify-center text-[var(--color-primary-light)] flex-shrink-0">
                      <Globe className="w-4 h-4" />
                    </div>
                  ) : (
                    <WalletTypeIcon type={selectedWallet?.type} size="sm" />
                  )}
                  <div className="min-w-0">
                    <p className="text-white text-sm font-semibold truncate">
                      {activeWalletId === "ALL"
                        ? "All Wallets (Global)"
                        : selectedWallet?.name || "Loading wallet..."}
                    </p>
                    <p className="text-slate-400 text-xs">
                      {activeWalletId === "ALL"
                        ? `${wallets.length} ${wallets.length === 1 ? "wallet" : "wallets"} included`
                        : selectedWallet
                        ? `${getCurrencyDisplayCode(selectedWallet.currency)} • ${formatMoney(selectedWallet.balance, selectedWallet.currency)}`
                        : "Fetching details"}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 transition-transform flex-shrink-0 ${
                    walletDropdownOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {walletDropdownOpen && (
                <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 glass-popup bg-[#1a1c23] border border-white/10 rounded-2xl shadow-2xl overflow-hidden animate-fade-in">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedWalletId("ALL");
                      setWalletDropdownOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-4 py-3 text-sm transition-colors cursor-pointer ${
                      activeWalletId === "ALL"
                        ? "bg-[var(--color-primary-subtle)] text-[var(--color-primary-light)]"
                        : "text-slate-200 hover:bg-white/5"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-7 h-7 rounded-lg bg-[var(--color-primary-subtle)] flex items-center justify-center text-[var(--color-primary-light)]">
                        <Globe className="w-4 h-4" />
                      </div>
                      <div className="text-left">
                        <p className="font-semibold">All Wallets (Global)</p>
                        <p className="text-[11px] text-slate-400">
                          Combine transactions from all accessible wallets
                        </p>
                      </div>
                    </div>
                    {activeWalletId === "ALL" && <Check className="w-4 h-4 flex-shrink-0" />}
                  </button>

                  {wallets.length > 0 && (
                    <div className="border-t border-white/8 max-h-60 overflow-y-auto divide-y divide-white/5">
                      {wallets.map((w) => {
                        const isSelected = activeWalletId === w._id;
                        return (
                          <button
                            key={w._id}
                            type="button"
                            onClick={() => {
                              setSelectedWalletId(w._id);
                              setWalletDropdownOpen(false);
                            }}
                            className={`w-full flex items-center justify-between px-4 py-3 text-sm transition-colors cursor-pointer ${
                              isSelected
                                ? "bg-[var(--color-primary-subtle)] text-[var(--color-primary-light)]"
                                : "text-slate-200 hover:bg-white/5"
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <WalletTypeIcon type={w.type} size="sm" />
                              <div className="text-left min-w-0">
                                <div className="flex items-center gap-2">
                                  <p className="font-semibold truncate">{w.name}</p>
                                  {w.isDefault && (
                                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-white/10 text-slate-300">
                                      DEFAULT
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-400">
                                  {getCurrencyDisplayCode(w.currency)} •{" "}
                                  {formatMoney(w.balance, w.currency)}
                                </p>
                              </div>
                            </div>
                            {isSelected && <Check className="w-4 h-4 flex-shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 2. Time Range Selector Card */}
          <div className="money-card bg-[#141519] border border-white/8 rounded-3xl p-4 sm:p-5 space-y-3.5 shadow-lg">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[var(--color-primary-light)]" />
                <h2 className="text-white text-sm font-bold">Time Range</h2>
              </div>
              <span className="text-[11px] text-slate-400 truncate max-w-[200px]">
                {dateConfig.label}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { key: "THIS_WEEK", label: "This Week" },
                  { key: "THIS_MONTH", label: "This Month" },
                  { key: "LAST_MONTH", label: "Last Month" },
                  { key: "THIS_QUARTER", label: "This Quarter" },
                  { key: "THIS_YEAR", label: "This Year" },
                  { key: "ALL_TIME", label: "All Time" },
                  { key: "CUSTOM", label: "Custom" },
                ] as Array<{ key: PresetRangeKey; label: string }>
              ).map((item) => {
                const active = rangePreset === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setRangePreset(item.key)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
                      active
                        ? "text-white shadow-sm"
                        : "bg-[#1b1d24] border-white/8 text-slate-300 hover:bg-white/5 hover:border-white/15"
                    }`}
                    style={
                      active
                        ? {
                            backgroundColor: "var(--color-primary-subtle)",
                            borderColor: "var(--color-primary-border)",
                            color: "var(--color-primary-light)",
                          }
                        : undefined
                    }
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {rangePreset === "CUSTOM" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="text-slate-400 text-xs block mb-1.5">
                    Start Date
                  </label>
                  <div className="w-full bg-[#1b1d24] border border-white/10 rounded-xl px-3 py-2.5">
                    <CustomDatePicker
                      value={customStart}
                      onChange={(val) => setCustomStart(val)}
                      placeholder="Start date"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-slate-400 text-xs block mb-1.5">
                    End Date
                  </label>
                  <div className="w-full bg-[#1b1d24] border border-white/10 rounded-xl px-3 py-2.5">
                    <CustomDatePicker
                      value={customEnd}
                      onChange={(val) => setCustomEnd(val)}
                      placeholder="End date"
                    />
                  </div>
                </div>
              </div>
            )}

            {dateConfig.error && (
              <div className="flex items-start gap-2 px-3 py-2.5 bg-red-500/10 border border-red-500/30 rounded-xl">
                <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                <p className="text-red-400 text-xs">{dateConfig.error}</p>
              </div>
            )}
          </div>

          {/* 3. Filters & Currency Conversion Card */}
          <div className="money-card bg-[#141519] border border-white/8 rounded-3xl p-4 sm:p-5 space-y-4 shadow-lg">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-[var(--color-primary-light)]" />
              <h2 className="text-white text-sm font-bold">
                Filters &amp; Currency
              </h2>
            </div>

            {/* Transaction Type Filter */}
            <div className="space-y-1.5">
              <label className="text-slate-400 text-xs block">
                Transaction Type
              </label>
              <div className="grid grid-cols-4 gap-1.5 bg-[#1b1d24] p-1 rounded-2xl border border-white/8">
                {(
                  [
                    { key: "ALL", label: "All" },
                    { key: "EXPENSE", label: "Expense" },
                    { key: "INCOME", label: "Income" },
                    { key: "DEBT", label: "Debt" },
                  ] as const
                ).map((t) => {
                  const active = typeFilter === t.key;
                  return (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setTypeFilter(t.key)}
                      className={`py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                        active
                          ? "bg-white/10 text-white shadow-sm"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Category Filter */}
            <div className="space-y-1.5">
              <label
                htmlFor="export-category-select"
                className="text-slate-400 text-xs block"
              >
                Category
              </label>
              <select
                id="export-category-select"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full bg-[#1b1d24] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none focus:border-[var(--color-primary-border)] cursor-pointer"
              >
                <option value="ALL">All Categories</option>
                {availableCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Optional Currency Conversion */}
            <div className="pt-2 border-t border-white/6 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#1b1d24] border border-white/8 flex items-center justify-center text-slate-300">
                    <ArrowRightLeft className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-white text-sm font-semibold">
                      Convert Currency
                    </p>
                    <p className="text-slate-400 text-[11px]">
                      Add converted amounts using live exchange rates
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={convertEnabled}
                  onClick={() => setConvertEnabled((v) => !v)}
                  className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                    convertEnabled ? "" : "bg-slate-700"
                  }`}
                  style={
                    convertEnabled
                      ? { backgroundColor: "var(--color-primary)" }
                      : undefined
                  }
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                      convertEnabled ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              {convertEnabled && (
                <button
                  type="button"
                  onClick={() => setIsCurrencyModalOpen(true)}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#1b1d24] border border-white/10 hover:border-white/20 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <CurrencyFlag
                      flag={targetCurrencyMeta.flag}
                      code={targetCurrency}
                      className="text-base"
                    />
                    <span className="text-white text-sm font-semibold">
                      {getCurrencyDisplayCode(targetCurrency)}
                    </span>
                    <span className="text-slate-400 text-xs">
                      {targetCurrencyMeta.name}
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-[var(--color-primary-light)]">
                    Change
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Live Preview & Export Action */}
        <div className="lg:col-span-5 space-y-4">
          <div className="money-card bg-[#141519] border border-white/8 rounded-3xl p-4 sm:p-5 space-y-4 shadow-lg">
            <div className="flex items-center justify-between">
              <h2 className="text-white text-sm font-bold">Live Preview</h2>
              {summary && !previewLoading && (
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-white/5 text-slate-300 border border-white/8">
                  {summary.count} {summary.count === 1 ? "record" : "records"}
                </span>
              )}
            </div>

            {previewLoading ? (
              <div className="py-10 flex flex-col items-center justify-center gap-2 text-slate-400">
                <Loader2 className="w-6 h-6 animate-spin text-[var(--color-primary-light)]" />
                <p className="text-xs">Calculating matching transactions…</p>
              </div>
            ) : previewError ? (
              <div className="flex items-start gap-2 px-3 py-3 bg-red-500/10 border border-red-500/30 rounded-2xl">
                <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                <p className="text-red-400 text-xs">{previewError}</p>
              </div>
            ) : dateConfig.error ? (
              <div className="py-8 text-center text-slate-400 text-xs">
                Fix the custom date range to preview matching records.
              </div>
            ) : summary && summary.count === 0 ? (
              <div className="py-8 text-center space-y-1.5">
                <p className="text-slate-300 text-sm font-semibold">
                  No matching transactions
                </p>
                <p className="text-slate-500 text-xs">
                  Try widening your date range or changing wallet/type filters.
                </p>
              </div>
            ) : summary ? (
              <>
                {/* 3-Column Summary */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-[#1b1d24] border border-white/6 rounded-2xl p-2.5">
                    <div className="flex items-center gap-1 text-emerald-400 text-[10px] font-semibold uppercase tracking-wider">
                      <TrendingUp className="w-3 h-3" />
                      <span>Inflows</span>
                    </div>
                    <p className="text-emerald-400 text-xs sm:text-sm font-bold mt-1 truncate">
                      {formatMoney(summary.inflow, summary.currency)}
                    </p>
                  </div>
                  <div className="bg-[#1b1d24] border border-white/6 rounded-2xl p-2.5">
                    <div className="flex items-center gap-1 text-rose-400 text-[10px] font-semibold uppercase tracking-wider">
                      <TrendingDown className="w-3 h-3" />
                      <span>Outflows</span>
                    </div>
                    <p className="text-rose-400 text-xs sm:text-sm font-bold mt-1 truncate">
                      {formatMoney(summary.outflow, summary.currency)}
                    </p>
                  </div>
                  <div className="bg-[#1b1d24] border border-white/6 rounded-2xl p-2.5">
                    <p className="text-slate-400 text-[10px] font-semibold uppercase tracking-wider">
                      Net
                    </p>
                    <p
                      className={`text-xs sm:text-sm font-bold mt-1 truncate ${
                        summary.net >= 0 ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {formatMoney(summary.net, summary.currency)}
                    </p>
                  </div>
                </div>

                {summary.isMixedCurrencyWithoutConversion && (
                  <p className="text-[11px] text-amber-400/90 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2">
                    Mixed currencies detected. Totals above are converted to{" "}
                    {getCurrencyDisplayCode(summary.currency)}. Enable{" "}
                    <span className="font-semibold">Convert Currency</span> to
                    include a converted column per row.
                  </p>
                )}

                {/* Sample Transactions List */}
                <div className="space-y-1.5">
                  <p className="text-slate-400 text-[11px] font-medium">
                    Recent matching entries ({Math.min(8, summary.count)} of{" "}
                    {summary.count})
                  </p>
                  <div className="divide-y divide-white/5 bg-[#1b1d24] border border-white/6 rounded-2xl overflow-hidden">
                    {previewData?.sampleTransactions.map((tx) => {
                      const displayAmt = convertEnabled
                        ? tx.convertedAmount
                        : tx.amount;
                      const displayCurr = convertEnabled
                        ? tx.targetCurrency
                        : tx.currency;
                      const amtColor =
                        tx.type === "INCOME"
                          ? "text-emerald-400"
                          : tx.type === "EXPENSE"
                          ? "text-rose-400"
                          : "text-amber-400";

                      return (
                        <div
                          key={tx._id}
                          className="flex items-center justify-between gap-2.5 px-3 py-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <CategoryIcon
                              categoryId={tx.category}
                              subCategoryId={tx.subCategory}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="text-white text-xs font-semibold truncate">
                                {tx.title}
                              </p>
                              <p className="text-slate-400 text-[10px] truncate">
                                {new Date(tx.date).toLocaleDateString("en-US", {
                                  month: "short",
                                  day: "numeric",
                                  year: "numeric",
                                })}{" "}
                                • {tx.walletName}
                              </p>
                            </div>
                          </div>
                          <div className="text-right flex-shrink-0">
                            <p className={`text-xs font-bold ${amtColor}`}>
                              {tx.type === "INCOME" ? "+" : tx.type === "EXPENSE" ? "-" : ""}
                              {formatMoney(displayAmt, displayCurr)}
                            </p>
                            {convertEnabled && tx.currency !== tx.targetCurrency && (
                              <p className="text-[10px] text-slate-500">
                                {formatMoney(tx.amount, tx.currency)}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : null}

            {/* Primary Export CTA */}
            <button
              type="button"
              disabled={!canExport}
              onClick={handleExport}
              className="w-full py-3.5 px-4 rounded-2xl text-white font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed hover:opacity-95 active:scale-[0.99]"
              style={{
                backgroundColor: "var(--color-primary)",
                boxShadow: canExport
                  ? "0 8px 20px -4px var(--color-primary-glow)"
                  : "none",
              }}
            >
              {isExporting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Generating Excel…</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>Download Excel (.xlsx)</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Currency Picker Modal */}
      <CurrencyPickerModal
        isOpen={isCurrencyModalOpen}
        onClose={() => setIsCurrencyModalOpen(false)}
        selectedCurrency={targetCurrency}
        walletCurrency={selectedWallet?.currency || userBaseCurrency}
        onSelect={(code) => {
          setTargetCurrency(code);
          setIsCurrencyModalOpen(false);
        }}
        title="Target Export Currency"
        description="All exported amounts and totals will be converted to this currency."
      />
    </div>
  );
}

export default function ExportTransactionsPage() {
  return (
    <Suspense
      fallback={
        <PageLoading
          title="Loading Export..."
          subtitle="Preparing your wallets & export options"
        />
      }
    >
      <ExportTransactionsContent />
    </Suspense>
  );
}
