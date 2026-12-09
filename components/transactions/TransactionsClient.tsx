"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  HelpCircle,
  Search,
  MoreVertical,
  ChevronDown,
  Globe,
  Check,
  X,
  Layers,
  Sliders,
  Trash2,
  ArrowRightLeft,
  RefreshCw,
  Edit3,
  Share2,
  CheckSquare,
  Square,
  ChevronRight,
  AlertTriangle,
  Lock,
  Sparkles,
  FileSpreadsheet,
  Users,
  HandCoins,
} from "lucide-react";
import {
  formatMoney,
  convertCurrency,
  getCurrencyDisplayCode,
  CURRENCY_INFO,
  SupportedCurrency,
  SUPPORTED_CURRENCIES,
} from "@/lib/currency";
import { WalletGraphic, CalendarIcon } from "@/components/ui/AppIcons";
import CategoryIcon from "@/components/ui/CategoryIcon";
import {
  getCategoryDisplayName,
  getTransactionIssues,
  checkCategoryStatus,
  TransactionIssue,
  isLoanCategory,
  isDebtCategory,
  isClaimableCategory,
} from "@/lib/categories";
import WalletSwitcher from "@/components/admin/WalletSwitcher";
import WalletTypeIcon from "@/components/ui/WalletTypeIcon";
import { CustomKeypadDrawer, safeEvaluateMath } from "@/components/admin/CustomKeypad";
import { useWalletContext } from "@/hooks/useWalletContext";
import { useToast } from "@/components/ui/Toast";
import CurrencyFlag from "@/components/admin/CurrencyFlag";
import PageLoading from "@/components/ui/PageLoading";
import { getCache, setCache, CACHE_KEYS, CACHE_TTL } from "@/lib/clientCache";
import type { SpotlightStep } from "@/components/transactions/OnboardingSpotlight";
import {
  generatePeriodTabs,
  type TimeRangeUnit,
  type ViewMode,
  type PeriodTabOption,
} from "@/lib/periodTabs";

const ShareWalletModal = dynamic(() => import("@/components/admin/ShareWalletModal"));
const OnboardingSpotlight = dynamic(() => import("@/components/transactions/OnboardingSpotlight"));
const ConfettiEffect = dynamic(() => import("@/components/transactions/ConfettiEffect"));
const ConvertDebtModal = dynamic(() => import("@/components/transactions/ConvertDebtModal"));
const ConvertClaimableModal = dynamic(() => import("@/components/transactions/ConvertClaimableModal"));

const ONBOARDING_STEPS: SpotlightStep[] = [
  {
    targetId: "spotlight-balance-section",
    title: "Wallet Balance & Currency",
    description:
      "💎 Monitor your total aggregated balance across all wallets. Tap the currency pill to instantly switch view currencies with real-time conversion rates.",
    preferredPlacement: "bottom",
  },
  {
    targetId: "spotlight-period-tabs",
    title: "Timeline Navigation",
    description:
      "⚡ Navigate across months, quarters, or weeks. Track past financial health or inspect future planned expenses with the scrollable period selector.",
    preferredPlacement: "bottom",
  },
  {
    targetId: "spotlight-cashflow-card",
    title: "Cashflow & Financial Reports",
    description:
      "📊 Track net savings with live Inflow vs. Outflow metrics. Tap 'View report for this period' to open detailed visual analytics and category breakdowns.",
    preferredPlacement: "bottom",
  },
  {
    targetId: "spotlight-transactions-list",
    title: "Activity Feed & Actions",
    description:
      "🎯 Your transactions are categorized automatically. Issue warnings highlight items needing attention. Use the ⋯ menu to transfer funds or bulk-manage entries.",
    preferredPlacement: "bottom",
  },
];

interface Wallet {
  _id: string;
  name: string;
  type: string;
  balance: number;
  currency: string;
  isDefault?: boolean;
  excludeFromTotal?: boolean;
  sharedWith?: Array<{ email: string; role: string }>;
}

interface DebtPayment {
  _id?: string;
  amount: number;
  currency?: string;
  date: string;
  walletName?: string;
  note?: string;
}

interface Transaction {
  _id: string;
  type: "EXPENSE" | "INCOME" | "DEBT" | "RECEIVABLE";
  title: string;
  amount: number;
  currency: string;
  convertedAmountIDR: number;
  category: string;
  subCategory?: string;
  date: string;
  description?: string;
  eventId?: string;
  eventName?: string;
  eventCurrency?: string;
  withPeople?: string[];
  debtParty?: string;
  debtDueDate?: string;
  debtRepaidAmount?: number;
  debtStatus?: "UNPAID" | "PARTIAL" | "PAID";
  debtPayments?: DebtPayment[];
  walletId?: { _id: string; name: string; currency: string } | string;
}

interface TransactionsClientProps {
  initialTransactions?: Transaction[];
  initialUserCurrency?: string;
  initialRates?: Record<string, number>;
  hasMoreInitial?: boolean;
}

export default function TransactionsClient({
  initialTransactions,
  initialUserCurrency,
  initialRates,
  hasMoreInitial = false,
}: TransactionsClientProps) {
  const router = useRouter();
  const { toast } = useToast();

  const {
    wallets,
    walletsLoading,
    setWallets,
    selectedWalletId,
    setSelectedWalletId,
    refreshWallets,
    activeWalletPermissions,
    getPermissionsForWallet,
  } = useWalletContext();

  const [timeRangeUnit, setTimeRangeUnit] = useState<TimeRangeUnit>("MONTH");
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>("offset_0");
  const [viewMode, setViewMode] = useState<ViewMode>("BY_DAY");
  const [transactions, setTransactions] = useState<Transaction[]>(() => {
    if (initialTransactions) return initialTransactions;
    if (typeof window !== "undefined") {
      const cached = getCache<Transaction[]>("moneydocs_transactions");
      if (cached && Array.isArray(cached) && cached.length > 0) return cached;
    }
    return [];
  });
  const [loading, setLoading] = useState(() => {
    if (initialTransactions) return false;
    if (typeof window !== "undefined") {
      const cached = getCache<Transaction[]>("moneydocs_transactions");
      if (cached && Array.isArray(cached) && cached.length > 0) return false;
    }
    return true;
  });
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [userCurrency, setUserCurrency] = useState(initialUserCurrency || "IDR");
  const [rates, setRates] = useState<Record<string, number>>(initialRates || {});

  const periodTabs = useMemo(() => generatePeriodTabs(timeRangeUnit), [timeRangeUnit]);
  const activeTabRef = useRef<HTMLButtonElement>(null);
  const tabsContainerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll tabs container: on open / mount or when "THIS MONTH" / "FUTURE" is selected,
  // scroll to the end so "FUTURE" tab is seen. If a past period is selected, center that tab.
  useEffect(() => {
    if (loading || walletsLoading) return;

    if (selectedPeriodId === "offset_0" || selectedPeriodId === "offset_1") {
      const scrollToEnd = () => {
        if (tabsContainerRef.current) {
          tabsContainerRef.current.scrollTo({
            left: tabsContainerRef.current.scrollWidth,
            behavior: "smooth",
          });
        }
      };

      scrollToEnd();
      const t1 = setTimeout(scrollToEnd, 50);
      const t2 = setTimeout(scrollToEnd, 200);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    } else {
      activeTabRef.current?.scrollIntoView({ inline: "center", behavior: "smooth" });
    }
  }, [loading, walletsLoading, transactions.length, timeRangeUnit, selectedPeriodId]);

  // UI state
  const [walletDropdownOpen, setWalletDropdownOpen] = useState(false);
  const [optionsMenuOpen, setOptionsMenuOpen] = useState(false);
  const canEditBalance =
    selectedWalletId === "ALL"
      ? (wallets as any[]).some((w) => getPermissionsForWallet(w._id).editBalance)
      : activeWalletPermissions.editBalance;

  const canDeleteTransactions =
    selectedWalletId === "ALL"
      ? (wallets as any[]).some((w) => getPermissionsForWallet(w._id).transactions.delete)
      : activeWalletPermissions.transactions.delete;

  const [timeRangeDropdownOpen, setTimeRangeDropdownOpen] = useState(false);
  const [isBulkDeleteMode, setIsBulkDeleteMode] = useState(false);
  const [selectedTxIds, setSelectedTxIds] = useState<string[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncToast, setSyncToast] = useState<string | null>(null);
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);
  const [showOnlyIssues, setShowOnlyIssues] = useState(false);
  const [convertingTx, setConvertingTx] = useState<Transaction | null>(null);
  const [isConvertModalOpen, setIsConvertModalOpen] = useState(false);
  const [convertingClaimableTx, setConvertingClaimableTx] = useState<Transaction | null>(null);
  const [isConvertClaimableModalOpen, setIsConvertClaimableModalOpen] = useState(false);

  // Receivables summary & Collect modal state
  const [showReceivablesPanel, setShowReceivablesPanel] = useState(false);
  const [receivableFilter, setReceivableFilter] = useState<"ALL" | "LENT" | "CLAIMABLE">("ALL");
  const [deletingReceivableTx, setDeletingReceivableTx] = useState<Transaction | null>(null);
  const [isDeletingReceivable, setIsDeletingReceivable] = useState(false);
  const [collectingTx, setCollectingTx] = useState<Transaction | null>(null);
  const [collectAmount, setCollectAmount] = useState("");
  const [collectWalletId, setCollectWalletId] = useState("");
  const [collectNote, setCollectNote] = useState("");
  const [submittingCollect, setSubmittingCollect] = useState(false);
  const [isCollectKeypadOpen, setIsCollectKeypadOpen] = useState(false);
  const [isCollectWalletDropdownOpen, setIsCollectWalletDropdownOpen] = useState(false);
  const collectWalletDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isCollectWalletDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        collectWalletDropdownRef.current &&
        !collectWalletDropdownRef.current.contains(e.target as Node)
      ) {
        setIsCollectWalletDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isCollectWalletDropdownOpen]);

  const formatCollectDisplayAmount = (val: string): string => {
    if (!val) return "0";
    if (/[+\-\u00d7\u00f7*/]/.test(val)) return val;
    const parts = val.split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return parts.join(".");
  };

  // Currency switcher state (matching user image dropdown)
  const [selectedDisplayCurrency, setSelectedDisplayCurrency] = useState<string | null>(null);
  const [currencyDropdownOpen, setCurrencyDropdownOpen] = useState(false);
  const currencyDropdownRef = useRef<HTMLDivElement>(null);

  // Onboarding Spotlight Tour state
  const [tourOpen, setTourOpen] = useState(false);
  const [currentTourStep, setCurrentTourStep] = useState(0);
  const [showCelebration, setShowCelebration] = useState(false);
  const [showCelebrationToast, setShowCelebrationToast] = useState(false);
  const [hasCompletedTour, setHasCompletedTour] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem("moneydocs_tour_completed_transactions") === "true") {
        setHasCompletedTour(true);
      }
    } catch {}
  }, []);

  const handleStartTour = () => {
    setCurrentTourStep(0);
    setTourOpen(true);
  };

  const handleNextTourStep = () => {
    if (currentTourStep < ONBOARDING_STEPS.length - 1) {
      setCurrentTourStep((s) => s + 1);
    } else {
      handleCompleteTour();
    }
  };

  const handlePrevTourStep = () => {
    if (currentTourStep > 0) {
      setCurrentTourStep((s) => s - 1);
    }
  };

  const handleCompleteTour = () => {
    setTourOpen(false);
    setHasCompletedTour(true);
    try {
      localStorage.setItem("moneydocs_tour_completed_transactions", "true");
    } catch {}
    setShowCelebration(true);
    setShowCelebrationToast(true);
    setTimeout(() => {
      setShowCelebrationToast(false);
    }, 4200);
  };

  // Modals
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);

  const walletDropdownRef = useRef<HTMLDivElement>(null);
  const optionsMenuRef = useRef<HTMLDivElement>(null);

  const fetchWallets = refreshWallets;

  const fetchTransactions = async (silent = false) => {
    if (!silent && transactions.length === 0) {
      setLoading(true);
    }
    try {
      const res = await fetch("/api/finance/transactions?limit=1000&noCount=1");
      const data = await res.json();
      const txList = data.transactions ?? [];
      setTransactions(txList);
      setCache("moneydocs_transactions", txList, 30_000);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialTransactions) {
      setCache("moneydocs_transactions", initialTransactions, 30_000);
      // Only fetch the rest in background if the server hit the initial cap
      if (hasMoreInitial) {
        fetchTransactions(true);
      }
    } else {
      fetchTransactions();
    }

    if (initialUserCurrency) {
      const existingUser = getCache<Record<string, unknown>>(CACHE_KEYS.USER) || {};
      setCache(CACHE_KEYS.USER, { ...existingUser, baseCurrency: initialUserCurrency }, CACHE_TTL.USER);
    } else {
      const cachedUser = getCache<{ baseCurrency: string }>(CACHE_KEYS.USER);
      if (cachedUser?.baseCurrency) {
        setUserCurrency(cachedUser.baseCurrency);
      } else {
        fetch("/api/finance/user")
          .then((r) => r.json())
          .then((d) => {
            if (d.user?.baseCurrency) {
              setUserCurrency(d.user.baseCurrency);
              setCache(CACHE_KEYS.USER, d.user, CACHE_TTL.USER);
            }
          });
      }
    }

    if (initialRates && Object.keys(initialRates).length > 0) {
      setCache(CACHE_KEYS.EXCHANGE_RATES, initialRates, CACHE_TTL.EXCHANGE_RATES);
    } else {
      const cachedRates = getCache<Record<string, number>>(CACHE_KEYS.EXCHANGE_RATES);
      if (cachedRates) {
        setRates(cachedRates);
      } else {
        fetch("/api/finance/exchange-rates")
          .then((r) => r.json())
          .then((d) => {
            if (d.rates) {
              setRates(d.rates);
              setCache(CACHE_KEYS.EXCHANGE_RATES, d.rates, CACHE_TTL.EXCHANGE_RATES);
            }
          });
      }
    }

    const onAdded = () => {
      fetchTransactions();
      fetchWallets();
    };
    window.addEventListener("transaction-added", onAdded);
    return () => window.removeEventListener("transaction-added", onAdded);
  }, []);

  // Reset custom display currency if selected wallet changes so it matches the newly selected wallet by default
  const prevWalletIdRef = useRef(selectedWalletId);
  useEffect(() => {
    if (prevWalletIdRef.current !== selectedWalletId) {
      prevWalletIdRef.current = selectedWalletId;
      setSelectedDisplayCurrency(null);
    }
  }, [selectedWalletId]);

  // Close menus on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (walletDropdownRef.current && !walletDropdownRef.current.contains(e.target as Node)) {
        setWalletDropdownOpen(false);
      }
      if (optionsMenuRef.current && !optionsMenuRef.current.contains(e.target as Node)) {
        setOptionsMenuOpen(false);
        setTimeRangeDropdownOpen(false);
      }
      if (currencyDropdownRef.current && !currencyDropdownRef.current.contains(e.target as Node)) {
        setCurrencyDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const selectedWallet = wallets.find((w) => w._id === selectedWalletId);
  const activeCurrency = selectedWallet ? selectedWallet.currency : userCurrency;
  const viewCurrency = selectedDisplayCurrency || activeCurrency;

  const toViewCurrency = (tx: Transaction): number => {
    const normTx = tx.currency === "NTD" ? "TWD" : tx.currency;
    const normView = viewCurrency === "NTD" ? "TWD" : viewCurrency;
    if (normTx === normView) return tx.amount;
    if (rates && Object.keys(rates).length > 0) {
      return convertCurrency(tx.amount, tx.currency, viewCurrency, rates);
    }
    if (viewCurrency === "IDR") return tx.convertedAmountIDR;
    const idrAmount = tx.convertedAmountIDR || convertCurrency(tx.amount, tx.currency, "IDR");
    return convertCurrency(idrAmount, "IDR", viewCurrency, rates);
  };

  const amountToViewCurrency = (amount: number, fromCurrency: string = "IDR"): number => {
    const normFrom = fromCurrency === "NTD" ? "TWD" : fromCurrency;
    const normView = viewCurrency === "NTD" ? "TWD" : viewCurrency;
    if (normFrom === normView) return amount;
    if (rates && Object.keys(rates).length > 0) {
      return convertCurrency(amount, normFrom, normView, rates);
    }
    const idrAmount = convertCurrency(amount, normFrom, "IDR");
    return convertCurrency(idrAmount, "IDR", normView, rates);
  };

  // Filter transactions
  const filteredTransactions = useMemo(() => {
    const activeTab =
      periodTabs.find((t) => t.id === selectedPeriodId) ||
      periodTabs.find((t) => t.id === "offset_0");

    // When viewing ALL wallets, exclude transactions from "excludeFromTotal" wallets
    const excludedWalletIds =
      selectedWalletId === "ALL"
        ? new Set(wallets.filter((w) => w.excludeFromTotal).map((w) => w._id))
        : new Set<string>();

    return transactions.filter((tx) => {
      if (selectedWalletId !== "ALL") {
        const txWid =
          typeof tx.walletId === "string"
            ? tx.walletId
            : typeof tx.walletId === "object" && tx.walletId
            ? String(tx.walletId._id || "")
            : "";
        if (String(txWid) !== String(selectedWalletId)) return false;
      } else {
        // Exclude transactions belonging to excluded wallets
        const txWid =
          typeof tx.walletId === "string"
            ? tx.walletId
            : typeof tx.walletId === "object" && tx.walletId
            ? String(tx.walletId._id || "")
            : null;
        if (txWid && excludedWalletIds.has(txWid)) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const titleMatch = (tx.title || "").toLowerCase().includes(q);
        const catMatch = (tx.category || "").toLowerCase().includes(q);
        const subCatMatch = (tx.subCategory || "").toLowerCase().includes(q);
        const catNameMatch = getCategoryDisplayName(tx.category, tx.subCategory).toLowerCase().includes(q);
        if (!titleMatch && !catMatch && !subCatMatch && !catNameMatch) return false;
      }

      const txDate = tx.date && !isNaN(new Date(tx.date).getTime()) ? new Date(tx.date) : new Date();

      if (activeTab) {
        if (activeTab.isFuture) {
          if (activeTab.startDate && txDate < activeTab.startDate) return false;
        } else {
          if (activeTab.startDate && txDate < activeTab.startDate) return false;
          if (activeTab.endDate && txDate > activeTab.endDate) return false;
        }
      }

      if (showOnlyIssues) {
        const issues = getTransactionIssues(tx, wallets);
        if (issues.length === 0) return false;
      }

      return true;
    });
  }, [transactions, selectedWalletId, selectedPeriodId, periodTabs, searchQuery, showOnlyIssues, wallets]);

  // Total transactions with issues in current period (before showOnlyIssues filter)
  const periodIssuesCount = useMemo(() => {
    const activeTab =
      periodTabs.find((t) => t.id === selectedPeriodId) ||
      periodTabs.find((t) => t.id === "offset_0");

    const excludedWalletIds =
      selectedWalletId === "ALL"
        ? new Set(wallets.filter((w) => w.excludeFromTotal).map((w) => w._id))
        : new Set<string>();

    return transactions.filter((tx) => {
      if (selectedWalletId !== "ALL") {
        const txWid =
          typeof tx.walletId === "string" ? tx.walletId : tx.walletId?._id;
        if (txWid !== selectedWalletId) return false;
      } else {
        const txWid =
          typeof tx.walletId === "string" ? tx.walletId : tx.walletId?._id;
        if (txWid && excludedWalletIds.has(txWid)) return false;
      }
      const txDate = tx.date && !isNaN(new Date(tx.date).getTime()) ? new Date(tx.date) : new Date();
      if (activeTab) {
        if (activeTab.isFuture) {
          if (activeTab.startDate && txDate < activeTab.startDate) return false;
        } else {
          if (activeTab.startDate && txDate < activeTab.startDate) return false;
          if (activeTab.endDate && txDate > activeTab.endDate) return false;
        }
      }
      return getTransactionIssues(tx, wallets).length > 0;
    }).length;
  }, [transactions, selectedWalletId, selectedPeriodId, periodTabs, wallets]);

  // Transactions in current period across ALL wallets that have no wallet assigned or deleted wallet
  const periodUnassignedWalletsCount = useMemo(() => {
    const activeTab =
      periodTabs.find((t) => t.id === selectedPeriodId) ||
      periodTabs.find((t) => t.id === "offset_0");

    return transactions.filter((tx) => {
      const txDate = tx.date && !isNaN(new Date(tx.date).getTime()) ? new Date(tx.date) : new Date();
      if (activeTab) {
        if (activeTab.isFuture) {
          if (activeTab.startDate && txDate < activeTab.startDate) return false;
        } else {
          if (activeTab.startDate && txDate < activeTab.startDate) return false;
          if (activeTab.endDate && txDate > activeTab.endDate) return false;
        }
      }
      const rawWid =
        typeof tx.walletId === "string"
          ? tx.walletId
          : typeof tx.walletId === "object" && tx.walletId
          ? String(tx.walletId._id || "")
          : "";
      return !rawWid || rawWid.trim() === "" || !wallets.some((w) => String(w._id) === String(rawWid));
    }).length;
  }, [transactions, selectedPeriodId, periodTabs, wallets]);

  // Inflow, Outflow, Net
  const { inflow, outflow, net } = useMemo(() => {
    let inf = 0;
    let out = 0;
    filteredTransactions.forEach((tx) => {
      const amt = toViewCurrency(tx);
      const isLoan = isLoanCategory(tx.category, tx.subCategory);
      if (tx.type === "INCOME") {
        inf += amt;
      } else if (tx.type === "EXPENSE") {
        out += amt;
      } else if (tx.type === "RECEIVABLE") {
        // Lending out deducts from wallet; Claimable does not. Collected repayments add cash back.
        if (!isClaimableCategory(tx.category, tx.subCategory)) {
          out += amt;
        }
        if (tx.debtPayments && tx.debtPayments.length > 0) {
          tx.debtPayments.forEach((p) => {
            inf += amountToViewCurrency(p.amount, p.currency || tx.currency);
          });
        } else if ((Number(tx.debtRepaidAmount) || 0) > 0) {
          inf += amountToViewCurrency(Number(tx.debtRepaidAmount) || 0, tx.currency);
        }
      } else if (tx.type === "DEBT") {
        if (isLoan) {
          inf += amt;
          if (tx.debtPayments && tx.debtPayments.length > 0) {
            tx.debtPayments.forEach((p) => {
              out += amountToViewCurrency(p.amount, p.currency || tx.currency);
            });
          }
        } else {
          // Debt payments/amounts are outflows deducted from account balance
          if (tx.debtPayments && tx.debtPayments.length > 0) {
            tx.debtPayments.forEach((p) => {
              out += amountToViewCurrency(p.amount, p.currency || tx.currency);
            });
          } else if ((Number(tx.debtRepaidAmount) || 0) > 0) {
            out += amountToViewCurrency(Number(tx.debtRepaidAmount) || 0, tx.currency);
          }
        }
      }
    });
    return { inflow: inf, outflow: out, net: inf - out };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredTransactions, viewCurrency, rates]);

  // Balance
  const totalBalance = useMemo(() => {
    if (selectedWallet) {
      if (selectedWallet.currency === viewCurrency) return selectedWallet.balance;
      return convertCurrency(selectedWallet.balance || 0, selectedWallet.currency, viewCurrency, rates);
    }
    return wallets.reduce((sum, w) => {
      return sum + convertCurrency(w.balance || 0, w.currency, viewCurrency, rates);
    }, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedWallet, wallets, viewCurrency, rates]);

  // Tour preview mode: when tour is running and user has no transactions/balance,
  // show representative dummy figures and activity feed so spotlights point to real content.
  const isTourPreview = tourOpen && filteredTransactions.length === 0;
  const displayBalance = isTourPreview && totalBalance === 0
    ? (viewCurrency === "IDR" ? 14850000 : 1250)
    : totalBalance;
  const displayInflow = isTourPreview && inflow === 0
    ? (viewCurrency === "IDR" ? 8500000 : 850)
    : inflow;
  const displayOutflow = isTourPreview && outflow === 0
    ? (viewCurrency === "IDR" ? 3200000 : 320)
    : outflow;
  const displayNet = isTourPreview && net === 0
    ? (viewCurrency === "IDR" ? 5300000 : 530)
    : net;

  // Group by day
  const groupedByDay = useMemo(() => {
    const groups: Record<string, { date: Date; items: Transaction[]; netDay: number; hasIssues: boolean }> = {};

    filteredTransactions.forEach((tx) => {
      const parsedDate = tx.date ? new Date(tx.date) : new Date();
      const d = isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

      const issues = getTransactionIssues(tx, wallets);
      if (!groups[key]) groups[key] = { date: d, items: [], netDay: 0, hasIssues: false };
      groups[key].items.push(tx);
      if (issues.length > 0) groups[key].hasIssues = true;

      const amt = toViewCurrency(tx);
      const isLoan = isLoanCategory(tx.category, tx.subCategory);
      if (tx.type === "INCOME") {
        groups[key].netDay += amt;
      } else if (tx.type === "EXPENSE") {
        groups[key].netDay -= amt;
      } else if (tx.type === "RECEIVABLE") {
        if (!isClaimableCategory(tx.category, tx.subCategory)) {
          groups[key].netDay -= amt;
        }
        if (tx.debtPayments && tx.debtPayments.length > 0) {
          tx.debtPayments.forEach((p) => {
            groups[key].netDay += amountToViewCurrency(p.amount, p.currency || tx.currency);
          });
        } else if ((Number(tx.debtRepaidAmount) || 0) > 0) {
          groups[key].netDay += amountToViewCurrency(Number(tx.debtRepaidAmount) || 0, tx.currency);
        }
      } else if (tx.type === "DEBT") {
        if (isLoan) {
          groups[key].netDay += amt;
          if (tx.debtPayments && tx.debtPayments.length > 0) {
            tx.debtPayments.forEach((p) => {
              groups[key].netDay -= amountToViewCurrency(p.amount, p.currency || tx.currency);
            });
          }
        } else {
          if (tx.debtPayments && tx.debtPayments.length > 0) {
            tx.debtPayments.forEach((p) => {
              groups[key].netDay -= amountToViewCurrency(p.amount, p.currency || tx.currency);
            });
          } else if ((Number(tx.debtRepaidAmount) || 0) > 0) {
            groups[key].netDay -= amountToViewCurrency(Number(tx.debtRepaidAmount) || 0, tx.currency);
          }
        }
      }
    });

    return Object.entries(groups).sort((a, b) => (a[0] < b[0] ? 1 : -1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredTransactions, viewCurrency, rates, wallets]);

  // Group by Category
  const groupedByCategory = useMemo(() => {
    const groups: Record<
      string,
      {
        category: string;
        subCategory?: string;
        items: Transaction[];
        total: number;
        type: string;
        isMissingOrInvalidCategory: boolean;
      }
    > = {};

    filteredTransactions.forEach((tx) => {
      const catKey = tx.category || "uncategorized";
      const key = `${catKey}_${tx.subCategory || "all"}`;
      const catStatus = checkCategoryStatus(tx.category, tx.subCategory);
      const isMissingOrInvalid =
        catStatus.isCategoryMissing ||
        catStatus.isCategoryNotFound ||
        catStatus.isSubCategoryNotFound;

      if (!groups[key]) {
        groups[key] = {
          category: tx.category || "uncategorized",
          subCategory: tx.subCategory,
          items: [],
          total: 0,
          type: tx.type || "EXPENSE",
          isMissingOrInvalidCategory: isMissingOrInvalid,
        };
      }
      groups[key].items.push(tx);
      const amt = toViewCurrency(tx);
      if (tx.type === "EXPENSE") {
        groups[key].total += amt;
      } else if (tx.type === "INCOME") {
        groups[key].total += amt;
      } else if (tx.type === "RECEIVABLE") {
        groups[key].total += amt;
      } else if (tx.type === "DEBT") {
        const isLoan = isLoanCategory(tx.category, tx.subCategory);
        if (isLoan) {
          groups[key].total += amt;
        } else {
          const debtPaid =
            tx.debtPayments && tx.debtPayments.length > 0
              ? tx.debtPayments.reduce(
                  (s, p) => s + amountToViewCurrency(p.amount, p.currency || tx.currency),
                  0
                )
              : amountToViewCurrency(Number(tx.debtRepaidAmount) || 0, tx.currency);
          groups[key].total += debtPaid;
        }
      } else {
        groups[key].total += amt;
      }
    });

    return Object.values(groups).sort((a, b) => {
      if (a.isMissingOrInvalidCategory && !b.isMissingOrInvalidCategory) return -1;
      if (!a.isMissingOrInvalidCategory && b.isMissingOrInvalidCategory) return 1;
      return b.total - a.total;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredTransactions, viewCurrency, rates]);

  // Receivables grouped by person (across all transactions in current wallet scope)
  const receivableSummary = useMemo(() => {
    const scopeTxs = transactions.filter((tx) => {
      if (tx.type !== "RECEIVABLE") return false;
      if (selectedWalletId !== "ALL") {
        const wId = typeof tx.walletId === "object" ? tx.walletId?._id : tx.walletId;
        if (wId !== selectedWalletId) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchParty = (tx.debtParty || "").toLowerCase().includes(q);
        const matchTitle = (tx.title || "").toLowerCase().includes(q);
        const matchDesc = (tx.description || "").toLowerCase().includes(q);
        if (!matchParty && !matchTitle && !matchDesc) return false;
      }
      return true;
    });

    const byPerson: Record<
      string,
      {
        person: string;
        items: Transaction[];
        totalLent: number;
        totalCollected: number;
        totalOwed: number;
        openCount: number;
        settledCount: number;
      }
    > = {};

    let totalOwedToUser = 0;
    let openCount = 0;
    let settledCount = 0;
    let lentCount = 0;
    let claimableCount = 0;

    scopeTxs.forEach((tx) => {
      const person = (tx.debtParty || tx.withPeople?.[0] || "Unknown Person").trim() || "Unknown Person";
      const key = person.toLowerCase();
      if (!byPerson[key]) {
        byPerson[key] = {
          person,
          items: [],
          totalLent: 0,
          totalCollected: 0,
          totalOwed: 0,
          openCount: 0,
          settledCount: 0,
        };
      }
      byPerson[key].items.push(tx);

      const repaid = Number(tx.debtRepaidAmount) || 0;
      const remaining = Math.max(0, tx.amount - repaid);
      const isSettled = tx.debtStatus === "PAID" || remaining <= 0;

      const lentView = amountToViewCurrency(tx.amount, tx.currency);
      const collectedView = amountToViewCurrency(Math.min(tx.amount, repaid), tx.currency);
      const owedView = isSettled ? 0 : amountToViewCurrency(remaining, tx.currency);

      byPerson[key].totalLent += lentView;
      byPerson[key].totalCollected += collectedView;
      byPerson[key].totalOwed += owedView;
      if (isClaimableCategory(tx.category, tx.subCategory)) {
        claimableCount += 1;
      } else {
        lentCount += 1;
      }
      if (isSettled) {
        byPerson[key].settledCount += 1;
        settledCount += 1;
      } else {
        byPerson[key].openCount += 1;
        openCount += 1;
        totalOwedToUser += owedView;
      }
    });

    const groups = Object.values(byPerson)
      .map((g) => ({
        ...g,
        items: g.items.sort((a, b) => {
          const aSettled = a.debtStatus === "PAID" || (Number(a.debtRepaidAmount) || 0) >= a.amount;
          const bSettled = b.debtStatus === "PAID" || (Number(b.debtRepaidAmount) || 0) >= b.amount;
          if (aSettled !== bSettled) return aSettled ? 1 : -1;
          return new Date(b.date).getTime() - new Date(a.date).getTime();
        }),
      }))
      .sort((a, b) => {
        if ((a.openCount > 0) !== (b.openCount > 0)) return a.openCount > 0 ? -1 : 1;
        return b.totalOwed - a.totalOwed;
      });

    return {
      groups,
      totalCount: scopeTxs.length,
      openCount,
      settledCount,
      lentCount,
      claimableCount,
      totalOwedToUser,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactions, selectedWalletId, searchQuery, viewCurrency, rates]);

  const visibleReceivableGroups = useMemo(() => {
    return receivableSummary.groups
      .map((personGroup) => {
        const visibleItems = personGroup.items.filter((tx) => {
          const isClaimable = isClaimableCategory(tx.category, tx.subCategory);
          if (receivableFilter === "LENT") return !isClaimable;
          if (receivableFilter === "CLAIMABLE") return isClaimable;
          return true;
        });
        return { ...personGroup, visibleItems };
      })
      .filter((g) => g.visibleItems.length > 0);
  }, [receivableSummary.groups, receivableFilter]);

  const openCollectModal = (tx: Transaction) => {
    const repaid = Number(tx.debtRepaidAmount) || 0;
    const remaining = Math.max(0, tx.amount - repaid);
    const txWid = typeof tx.walletId === "object" ? tx.walletId?._id : tx.walletId;
    const defaultWid =
      (txWid && wallets.some((w) => w._id === txWid) ? txWid : "") ||
      (selectedWalletId !== "ALL" ? selectedWalletId : "") ||
      wallets.find((w) => w.isDefault)?._id ||
      wallets[0]?._id ||
      "";
    setCollectingTx(tx);
    setCollectAmount(String(remaining));
    setCollectWalletId(defaultWid);
    setCollectNote("");
    setIsCollectKeypadOpen(false);
    setIsCollectWalletDropdownOpen(false);
  };

  const handleCollectSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!collectingTx) return;
    setIsCollectKeypadOpen(false);
    const evaluated = safeEvaluateMath(collectAmount);
    const numAmt = Number(evaluated);
    if (isNaN(numAmt) || !isFinite(numAmt) || numAmt <= 0) {
      toast("Enter a valid repayment amount.", "error");
      return;
    }
    if (!collectWalletId) {
      toast("Select a wallet to receive the repayment.", "error");
      return;
    }
    const isClaimable = isClaimableCategory(collectingTx.category, collectingTx.subCategory);
    setSubmittingCollect(true);
    try {
      const res = await fetch(`/api/finance/transactions/${collectingTx._id}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: numAmt,
          walletId: collectWalletId,
          date: new Date().toISOString(),
          note: collectNote.trim() || (isClaimable ? "Receivable claimed" : "Receivable collected"),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || "Failed to collect repayment.", "error");
        return;
      }
      if (data.transaction) {
        setTransactions((prev) =>
          prev.map((t) => (t._id === collectingTx._id ? { ...t, ...data.transaction } : t))
        );
      }
      await refreshWallets();
      toast(isClaimable ? "Receivable claimed into wallet!" : "Repayment collected into wallet!", "success");
      setCollectingTx(null);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("transaction-added"));
      }
      router.refresh();

      if (isClaimable && data.transaction) {
        const updatedRepaid = Number(data.transaction.debtRepaidAmount) || 0;
        const updatedRemaining = Math.max(0, (data.transaction.amount || 0) - updatedRepaid);
        if (updatedRemaining <= 0 || data.transaction.debtStatus === "PAID") {
          setTimeout(() => {
            setConvertingClaimableTx(data.transaction);
            setIsConvertClaimableModalOpen(true);
          }, 350);
        }
      }
    } catch {
      toast("Network error while collecting repayment.", "error");
    } finally {
      setSubmittingCollect(false);
    }
  };

  const getDayHeading = (date: Date) => {
    const now = new Date();
    const isToday =
      date.getDate() === now.getDate() &&
      date.getMonth() === now.getMonth() &&
      date.getFullYear() === now.getFullYear();

    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const isYesterday =
      date.getDate() === yesterday.getDate() &&
      date.getMonth() === yesterday.getMonth() &&
      date.getFullYear() === yesterday.getFullYear();

    const dayName = isToday
      ? "Today"
      : isYesterday
      ? "Yesterday"
      : date.toLocaleDateString("en-US", { weekday: "long" });

    const monthYear = date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    return { dayNumber: String(date.getDate()).padStart(2, "0"), dayName, monthYear };
  };

  const handleSynchronize = async () => {
    setOptionsMenuOpen(false);
    setIsSyncing(true);
    try {
      await fetch("/api/finance/wallets/sync", { method: "POST" }).catch(() => {});
      await Promise.all([fetchTransactions(), fetchWallets()]);
      setSyncToast("Data synchronized successfully!");
      setTimeout(() => setSyncToast(null), 3000);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedTxIds.length === 0) return;

    try {
      const res = await fetch("/api/finance/transactions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedTxIds }),
      });
      if (res.ok) {
        const deletedCount = selectedTxIds.length;
        setSelectedTxIds([]);
        setIsBulkDeleteMode(false);
        setShowBulkDeleteConfirm(false);
        fetchTransactions();
        fetchWallets();
        if (typeof window !== "undefined") {
          window.dispatchEvent(new Event("transaction-added"));
        }
        router.refresh();
        toast(
          deletedCount === 1
            ? "Transaction deleted — balances & budgets updated"
            : `${deletedCount} transactions deleted — balances & budgets updated`,
          "info"
        );
      }
    } catch {
      toast("Failed to delete transactions", "error");
    }
  };

  const handleDeleteReceivable = async () => {
    if (!deletingReceivableTx || isDeletingReceivable) return;
    setIsDeletingReceivable(true);
    try {
      const res = await fetch(`/api/finance/transactions/${deletingReceivableTx._id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setDeletingReceivableTx(null);
        fetchTransactions();
        fetchWallets();
        if (typeof window !== "undefined") {
          window.dispatchEvent(new Event("transaction-added"));
        }
        router.refresh();
        toast("Receivable deleted — balances updated", "info");
      } else {
        toast("Failed to delete receivable", "error");
      }
    } catch {
      toast("Failed to delete receivable", "error");
    } finally {
      setIsDeletingReceivable(false);
    }
  };

  const toggleSelectTx = (id: string) => {
    setSelectedTxIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedTxIds.length === filteredTransactions.length) {
      setSelectedTxIds([]);
    } else {
      setSelectedTxIds(filteredTransactions.map((tx) => tx._id));
    }
  };

  const walletLabel = selectedWallet ? selectedWallet.name : "Global";
  const activeCurrencyDisplay = getCurrencyDisplayCode(activeCurrency);

  if (loading || walletsLoading) {
    return (
      <PageLoading
        title="Loading Transactions..."
        subtitle="Fetching financial records & categories"
      />
    );
  }

  return (
    <div className="px-4 pt-3 pb-nav-safe max-w-lg mx-auto space-y-4">
      {/* Toast Alert */}
      {syncToast && (
        <div
          className="fixed top-[calc(1rem+env(safe-area-inset-top,0px))] left-1/2 -translate-x-1/2 z-[60] px-4 py-2 text-white font-bold text-xs rounded-full shadow-xl flex items-center gap-2 animate-bounce"
          style={{ backgroundColor: "var(--color-primary)", boxShadow: "var(--color-primary-glow)" }}
        >
          <Check className="w-4 h-4" />
          <span>{syncToast}</span>
        </div>
      )}

      {/* â”€â”€ Top Bar â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      {isBulkDeleteMode ? (
        <div className="flex items-center justify-between py-1 bg-[#1a1c24] px-3 rounded-2xl border border-white/10 animate-fade-in">
          <button
            onClick={() => {
              setIsBulkDeleteMode(false);
              setSelectedTxIds([]);
            }}
            className="text-xs font-semibold text-slate-400 hover:text-white"
          >
            Cancel
          </button>
          <span className="text-xs font-bold text-white">
            {selectedTxIds.length} selected
          </span>
          <button
            onClick={toggleSelectAll}
            className="text-xs font-semibold text-[var(--color-primary-light)] hover:opacity-80"
          >
            {selectedTxIds.length === filteredTransactions.length ? "Deselect All" : "Select All"}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-3 items-center py-1">
          {/* Left: Help / Guide Tour */}
          <div className="flex items-center justify-start">
            <button
              type="button"
              onClick={handleStartTour}
              className="relative w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white transition-colors cursor-pointer group"
              title="Interactive Tour & Guide"
              aria-label="Start Onboarding Spotlight Tour"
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

          {/* Center: Wallet Switcher Pill */}
          <div className="flex items-center justify-center">
            <WalletSwitcher />
          </div>

          {/* Right: Search & 3-Dot Options */}
          <div className="flex items-center justify-end gap-1">
            <button
              onClick={() => setSearchOpen((s) => !s)}
              className="w-9 h-9 rounded-full bg-white/5 flex items-center justify-center text-slate-400 hover:text-white transition-colors"
            >
              <Search className="w-4 h-4" />
            </button>

            {/* 3-Dot Options Menu */}
            <div className="relative" ref={optionsMenuRef}>
              <button
                onClick={() => setOptionsMenuOpen((v) => !v)}
                className="w-9 h-9 rounded-full bg-white/5 flex items-center justify-center text-slate-400 hover:text-white transition-colors cursor-pointer"
                aria-label="Options"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {optionsMenuOpen && (
                <div className="absolute right-0 top-[calc(100%+6px)] z-[60] w-56 glass-popup bg-[#1a1c23] border border-white/10 rounded-2xl shadow-2xl py-2 divide-y divide-white/6 animate-fade-in text-sm text-slate-200">
                  <div className="py-1">
                    {/* 1. Select time range */}
                    <div className="relative">
                      <button
                        onClick={() => setTimeRangeDropdownOpen((v) => !v)}
                        className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-white/5 transition-colors text-left"
                      >
                        <div className="flex items-center gap-3">
                          <CalendarIcon size={16} color="#94a3b8" />
                          <span>Select time range</span>
                        </div>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                      </button>

                      {timeRangeDropdownOpen && (
                        <div className="bg-[#21242d] px-2 py-1.5 mx-2 rounded-xl space-y-1 mb-1 border border-white/8">
                          {(["DAY", "WEEK", "MONTH", "QUARTER", "YEAR"] as const).map((r) => (
                            <button
                              key={r}
                              onClick={() => {
                                setTimeRangeUnit(r);
                                setSelectedPeriodId("offset_0");
                                setTimeRangeDropdownOpen(false);
                                setOptionsMenuOpen(false);
                              }}
                              className={`w-full text-left px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between ${
                                timeRangeUnit === r
                                  ? "bg-[var(--color-primary-subtle)] text-[var(--color-primary-light)]"
                                  : "text-slate-300 hover:bg-white/5"
                              }`}
                            >
                              <span>{r === "DAY" ? "Day" : r === "WEEK" ? "Week" : r === "MONTH" ? "Month" : r === "QUARTER" ? "Quarter" : "Year"}</span>
                              {timeRangeUnit === r && <Check className="w-3.5 h-3.5" />}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* 2. View by category */}
                    <button
                      onClick={() => {
                        setViewMode((m) => (m === "BY_DAY" ? "BY_CATEGORY" : "BY_DAY"));
                        setOptionsMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-white/5 transition-colors text-left"
                    >
                      <Layers className="w-4 h-4 text-slate-400" />
                      <span>{viewMode === "BY_DAY" ? "View by category" : "View by day"}</span>
                    </button>

                    {/* 3. Adjust Balance */}
                    {canEditBalance && (
                      <button
                        onClick={() => {
                          setOptionsMenuOpen(false);
                          const targetId = selectedWalletId !== "ALL" ? selectedWalletId : wallets[0]?._id;
                          router.push(`/transactions/adjust-balance${targetId ? `?walletId=${targetId}` : ""}`);
                        }}
                        className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-white/5 transition-colors text-left"
                      >
                        <Sliders className="w-4 h-4 text-slate-400" />
                        <span>Adjust Balance</span>
                      </button>
                    )}

                    {/* 4. Delete transactions */}
                    {canDeleteTransactions && (
                      <button
                        onClick={() => {
                          setIsBulkDeleteMode(true);
                          setOptionsMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-red-500/10 text-red-400 transition-colors text-left"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Delete transactions</span>
                      </button>
                    )}
                  </div>

                  <div className="py-1">
                    {/* 5. Transfer money */}
                    <button
                      onClick={() => {
                        setOptionsMenuOpen(false);
                        const targetId = selectedWalletId !== "ALL" ? selectedWalletId : wallets[0]?._id;
                        router.push(`/transactions/transfer${targetId ? `?fromWalletId=${targetId}` : ""}`);
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-white/5 transition-colors text-left"
                    >
                      <ArrowRightLeft className="w-4 h-4 text-slate-400" />
                      <span>Transfer money</span>
                    </button>

                    {/* 5b. Export to Excel */}
                    <button
                      onClick={() => {
                        setOptionsMenuOpen(false);
                        const query =
                          selectedWalletId && selectedWalletId !== "ALL"
                            ? `?walletId=${selectedWalletId}`
                            : "";
                        router.push(`/transactions/export${query}`);
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-white/5 transition-colors text-left"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-slate-400" />
                      <span>Export to Excel</span>
                    </button>

                    {/* 6. Synchronize */}
                    <button
                      onClick={handleSynchronize}
                      disabled={isSyncing}
                      className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-white/5 transition-colors text-left"
                    >
                      <RefreshCw className={`w-4 h-4 text-slate-400 ${isSyncing ? "animate-spin text-[var(--color-primary-light)]" : ""}`} />
                      <span>{isSyncing ? "Synchronizing…" : "Synchronize"}</span>
                    </button>

                    {/* 7. Edit wallet */}
                    <button
                      onClick={() => {
                        setOptionsMenuOpen(false);
                        router.push(
                          selectedWalletId && selectedWalletId !== "ALL"
                            ? `/wallets/${selectedWalletId}`
                            : "/wallets"
                        );
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-white/5 transition-colors text-left"
                    >
                      <Edit3 className="w-4 h-4 text-slate-400" />
                      <span>Edit wallet</span>
                    </button>

                    {/* 8. Share wallet */}
                    <button
                      onClick={() => {
                        setIsShareModalOpen(true);
                        setOptionsMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-white/5 transition-colors text-left"
                    >
                      <Share2 className="w-4 h-4 text-slate-400" />
                      <span>Share wallet</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Search Input */}
      {searchOpen && (
        <div className="flex items-center gap-2 bg-[#1b1d24] border border-white/10 rounded-2xl px-3 py-2 animate-fade-in">
          <Search className="w-4 h-4 text-slate-500" />
          <input
            type="text"
            placeholder="Search this period..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="flex-1 bg-transparent text-xs text-white placeholder-slate-500 outline-none"
            autoFocus
          />
          {searchQuery && (
            <button onClick={() => setSearchQuery("")}>
              <X className="w-4 h-4 text-slate-400" />
            </button>
          )}
        </div>
      )}

      {/* Balance Summary */}
      <div id="spotlight-balance-section" className="text-center pt-1 pb-2">
        <p className="text-slate-400 text-xs font-medium uppercase tracking-wider">Balance</p>
        <h1 className="text-white text-3xl font-extrabold tracking-tight mt-0.5">
          {formatMoney(displayBalance, viewCurrency)}
        </h1>
        
        {/* Currency Switcher Dropdown matching user image */}
        <div className="relative inline-block mt-1.5" ref={currencyDropdownRef}>
          <button
            type="button"
            onClick={() => setCurrencyDropdownOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1b1d24] border border-white/8 hover:border-white/15 transition-all text-xs font-bold text-slate-200 cursor-pointer shadow-sm active:scale-95"
            aria-label="Change currency"
          >
            <span>{getCurrencyDisplayCode(viewCurrency)}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                currencyDropdownOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {currencyDropdownOpen && (
            <div className="absolute top-[calc(100%+6px)] left-1/2 -translate-x-1/2 z-[70] w-60 max-h-64 glass-popup bg-[#1a1c23] border border-white/10 rounded-2xl shadow-2xl overflow-y-auto animate-fade-in py-1 divide-y divide-white/6 text-left">
              {SUPPORTED_CURRENCIES.map((code) => {
                const info = CURRENCY_INFO[code];
                const isSelected =
                  (viewCurrency === "NTD" ? "TWD" : viewCurrency) === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => {
                      setSelectedDisplayCurrency(code);
                      setCurrencyDropdownOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-[var(--color-primary-subtle)] text-[var(--color-primary-light)]"
                        : "text-slate-300 hover:bg-white/5"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CurrencyFlag flag={info.flag} code={code} className="text-base flex-shrink-0" />
                      <div className="truncate">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-white">{info.displayCode}</span>
                          <span className="text-[11px] text-slate-400">({info.symbol})</span>
                        </div>
                        <p className="text-[10px] text-slate-400 font-normal truncate">{info.name}</p>
                      </div>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-[var(--color-primary-light)] flex-shrink-0 ml-2" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Horizontally scrollable period tabs */}
      <div
        ref={tabsContainerRef}
        id="spotlight-period-tabs"
        className="flex items-center gap-2 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden border-b border-white/8 text-xs font-bold tracking-wider px-2 scroll-smooth"
      >
        {periodTabs.map((tab) => {
          const isActive = selectedPeriodId === tab.id;
          return (
            <button
              key={tab.id}
              ref={isActive ? activeTabRef : null}
              onClick={() => setSelectedPeriodId(tab.id)}
              className={`flex-shrink-0 px-3 pb-3 text-center transition-colors relative whitespace-nowrap ${
                isActive ? "text-white font-extrabold" : "text-slate-500 hover:text-slate-300"
              }`}
            >
              {tab.label}
              {isActive && (
                <div className="absolute bottom-0 left-2 right-2 h-0.5 bg-white rounded-full" />
              )}
            </button>
          );
        })}
      </div>

      {/* Inflow / Outflow Summary Card */}
      <div id="spotlight-cashflow-card" className="money-card p-4 bg-[#141519] border border-white/8 rounded-2xl space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400">Inflow</span>
          <span className="text-sky-400 font-bold">{formatMoney(displayInflow, viewCurrency)}</span>
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400">Outflow</span>
          <span className="text-red-400 font-bold">{formatMoney(displayOutflow, viewCurrency)}</span>
        </div>

        <div className="border-t border-white/8 pt-1 flex justify-end">
          <span className={`text-sm font-extrabold ${displayNet >= 0 ? "text-slate-200" : "text-white"}`}>
            {displayNet >= 0 ? "+" : ""}
            {formatMoney(displayNet, viewCurrency)}
          </span>
        </div>

        <div className="pt-2 text-center">
          {(() => {
            const activePeriodTab =
              periodTabs.find((t) => t.id === selectedPeriodId) ||
              periodTabs.find((t) => t.id === "offset_0");
            const startParam = activePeriodTab?.startDate
              ? `&startDate=${encodeURIComponent(activePeriodTab.startDate.toISOString())}`
              : "";
            const endParam = activePeriodTab?.endDate
              ? `&endDate=${encodeURIComponent(activePeriodTab.endDate.toISOString())}`
              : "";
            const labelParam = activePeriodTab?.label
              ? `&label=${encodeURIComponent(activePeriodTab.label)}`
              : "";

            return (
              <Link
                href={`/transactions/report?period=${
                  selectedPeriodId === "offset_-1"
                    ? "LAST_MONTH"
                    : selectedPeriodId === "offset_1"
                    ? "FUTURE"
                    : "THIS_MONTH"
                }&unit=${timeRangeUnit}&periodId=${selectedPeriodId}&wallet=${selectedWalletId}&currency=${viewCurrency}${startParam}${endParam}${labelParam}`}
                className="block w-full py-2.5 rounded-full text-xs font-bold tracking-wide transition-opacity hover:opacity-90 border"
                style={{
                  backgroundColor: "var(--color-primary-subtle)",
                  borderColor: "var(--color-primary-border)",
                  color: "var(--color-primary-light)",
                }}
              >
                View report for this period
              </Link>
            );
          })()}
        </div>
      </div>

      {/* Warning Banners for Issues and Unassigned Wallets */}
      {selectedWalletId !== "ALL" && periodUnassignedWalletsCount > 0 && (
        <div className="bg-sky-500/10 border border-sky-500/25 rounded-2xl p-3 flex items-center justify-between gap-3 text-xs animate-fade-in">
          <div className="flex items-center gap-2.5 min-w-0 text-slate-300">
            <div className="w-7 h-7 rounded-lg bg-sky-500/20 text-sky-400 flex items-center justify-center flex-shrink-0">
              <WalletGraphic size={16} />
            </div>
            <span className="truncate">
              {periodUnassignedWalletsCount} transaction{periodUnassignedWalletsCount !== 1 ? "s" : ""} in this period have no wallet assigned.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSelectedWalletId("ALL")}
            className="px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 font-bold text-[11px] whitespace-nowrap cursor-pointer transition-colors"
          >
            View in Global
          </button>
        </div>
      )}

      {periodIssuesCount > 0 && (
        <div className="bg-gradient-to-r from-amber-500/10 to-orange-500/10 border border-amber-500/25 rounded-2xl p-3.5 flex items-start gap-3 animate-fade-in">
          <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center flex-shrink-0 mt-0.5">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-white text-xs font-bold">
                {periodIssuesCount} transaction{periodIssuesCount !== 1 ? "s" : ""} need attention
              </p>
              <button
                type="button"
                onClick={() => setShowOnlyIssues((v) => !v)}
                className={`text-[11px] font-bold px-2.5 py-1 rounded-xl transition-all cursor-pointer ${
                  showOnlyIssues
                    ? "bg-amber-400 text-black shadow-md shadow-amber-400/20"
                    : "bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 border border-amber-500/30"
                }`}
              >
                {showOnlyIssues ? "Show All" : "Filter Issues"}
              </button>
            </div>
            <p className="text-slate-400 text-[11px] mt-1 leading-relaxed">
              Some transactions have missing or non-existent categories or wallets. Tap any item to fix its details.
            </p>
          </div>
        </div>
      )}

      {/* Receivables Summary & Grouped by Person */}
      {receivableSummary.totalCount > 0 && (
        <div className="bg-[#141519] border border-cyan-500/20 rounded-2xl overflow-hidden shadow-sm animate-fade-in">
          <div className="flex items-center justify-between px-4 py-3 bg-cyan-500/[0.06] border-b border-white/6">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-500/25 text-cyan-400 flex items-center justify-center flex-shrink-0">
                <HandCoins className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-white text-xs font-bold flex items-center gap-2">
                  <span>Receivables · Owed to You</span>
                </p>
                <p className="text-[11px] text-cyan-300 font-bold mt-0.5">
                  Total Owed: {formatMoney(receivableSummary.totalOwedToUser, viewCurrency)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowReceivablesPanel((v) => !v)}
              className="text-[11px] font-semibold text-cyan-300 hover:text-white px-2.5 py-1 rounded-xl bg-white/5 hover:bg-white/10 transition-colors cursor-pointer flex-shrink-0"
            >
              {showReceivablesPanel ? "Hide" : "Show"}
            </button>
          </div>

          {showReceivablesPanel && (
            <div className="p-3 space-y-3">
              {/* All / Lent / Claimable filter */}
              <div className="flex items-center gap-1.5">
                {(["ALL", "LENT", "CLAIMABLE"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setReceivableFilter(f)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                      receivableFilter === f
                        ? f === "CLAIMABLE"
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                          : "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30"
                        : "bg-white/5 text-slate-400 hover:text-slate-200 border border-transparent"
                    }`}
                  >
                    {f === "ALL"
                      ? `All (${receivableSummary.totalCount})`
                      : f === "LENT"
                      ? `Lent (${receivableSummary.lentCount})`
                      : `Claimable (${receivableSummary.claimableCount})`}
                  </button>
                ))}
              </div>

              {/* Grouped by Person */}
              {visibleReceivableGroups.length === 0 ? (
                (() => {
                  const emptyConfig = {
                    ALL: {
                      title: "No receivables yet",
                      description: "Money owed to you or pending claims will appear here.",
                      accent: "bg-cyan-500/10 border-cyan-500/20 text-cyan-400",
                      Icon: HandCoins,
                    },
                    LENT: {
                      title: "No lent receivables",
                      description: "Money you've lent to friends or family will appear here.",
                      accent: "bg-cyan-500/10 border-cyan-500/20 text-cyan-400",
                      Icon: HandCoins,
                    },
                    CLAIMABLE: {
                      title: "No claimable receivables",
                      description: "Pending reimbursements, refunds, or claimable items will appear here.",
                      accent: "bg-emerald-500/10 border-emerald-500/20 text-emerald-400",
                      Icon: Sparkles,
                    },
                  }[receivableFilter];
                  const EmptyIcon = emptyConfig.Icon;

                  return (
                    <div className="rounded-xl bg-[#181a20]/70 border border-dashed border-white/10 px-4 py-6 text-center animate-fade-in">
                      <div
                        className={`w-10 h-10 rounded-xl border mx-auto mb-2.5 flex items-center justify-center ${emptyConfig.accent}`}
                      >
                        <EmptyIcon className="w-5 h-5" />
                      </div>
                      <p className="text-xs font-bold text-white">{emptyConfig.title}</p>
                      <p className="text-[11px] text-slate-400 mt-1 max-w-[260px] mx-auto leading-relaxed">
                        {emptyConfig.description}
                      </p>
                      {receivableFilter !== "ALL" && receivableSummary.totalCount > 0 && (
                        <div className="mt-3 flex items-center justify-center gap-2">
                          {receivableFilter === "CLAIMABLE" && receivableSummary.lentCount > 0 && (
                            <button
                              type="button"
                              onClick={() => setReceivableFilter("LENT")}
                              className="px-3 py-1.5 rounded-full text-[11px] font-semibold bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/25 transition-colors cursor-pointer"
                            >
                              View Lent ({receivableSummary.lentCount})
                            </button>
                          )}
                          {receivableFilter === "LENT" && receivableSummary.claimableCount > 0 && (
                            <button
                              type="button"
                              onClick={() => setReceivableFilter("CLAIMABLE")}
                              className="px-3 py-1.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/25 transition-colors cursor-pointer"
                            >
                              View Claimable ({receivableSummary.claimableCount})
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setReceivableFilter("ALL")}
                            className="px-3 py-1.5 rounded-full text-[11px] font-semibold bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 transition-colors cursor-pointer"
                          >
                            Show All ({receivableSummary.totalCount})
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()
              ) : (
                <div className="space-y-2.5">
                  {visibleReceivableGroups.map((personGroup) => {
                    const { visibleItems } = personGroup;
                    const isPersonSettled = personGroup.openCount === 0;
                    const initial = (personGroup.person[0] || "P").toUpperCase();

                    return (
                      <div
                        key={personGroup.person}
                        className="rounded-xl bg-[#181a20] border border-white/6 overflow-hidden"
                      >
                        <div className="flex items-center justify-between px-3 py-2.5 bg-white/[0.02] border-b border-white/5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-7 h-7 rounded-full bg-cyan-500/15 border border-cyan-500/25 text-cyan-300 flex items-center justify-center text-xs font-bold flex-shrink-0">
                              {initial}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-white text-xs font-bold truncate">{personGroup.person}</span>
                                <span
                                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                                    isPersonSettled
                                      ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/25"
                                      : "bg-cyan-500/15 text-cyan-300 border border-cyan-500/25"
                                  }`}
                                >
                                  {isPersonSettled ? "Settled" : "Open"}
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-400">
                                {personGroup.items.length} item{personGroup.items.length > 1 ? "s" : ""} · Total {formatMoney(personGroup.totalLent, viewCurrency)}
                              </p>
                            </div>
                          </div>
                          <div className="text-right flex-shrink-0 pl-2">
                            <p className="text-[10px] text-slate-400 uppercase font-semibold">Owed</p>
                            <p className={`text-xs font-extrabold ${isPersonSettled ? "text-emerald-400" : "text-cyan-400"}`}>
                              {formatMoney(personGroup.totalOwed, viewCurrency)}
                            </p>
                          </div>
                        </div>

                        <div className="divide-y divide-white/5">
                          {visibleItems.map((tx) => {
                            const repaid = Number(tx.debtRepaidAmount) || 0;
                            const remaining = Math.max(0, tx.amount - repaid);
                            const isSettled = tx.debtStatus === "PAID" || remaining <= 0;
                            const isPartial = !isSettled && repaid > 0;
                            const isClaimable = isClaimableCategory(tx.category, tx.subCategory);
                            const redundantLentTitle = `lent to ${personGroup.person.toLowerCase()}`;
                            const displayTitle =
                              !tx.title || tx.title.trim().toLowerCase() === redundantLentTitle
                                ? getCategoryDisplayName(tx.category, tx.subCategory)
                                : tx.title;
                            return (
                              <div
                                key={tx._id}
                                onClick={() => router.push(`/transactions/${tx._id}`)}
                                className="flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-white/[0.03] cursor-pointer transition-colors"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <p className="text-xs font-semibold text-white truncate">{displayTitle}</p>
                                    <span
                                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                                        isSettled
                                          ? "bg-emerald-500/15 text-emerald-300"
                                          : isPartial
                                          ? "bg-amber-500/15 text-amber-300"
                                          : isClaimable
                                          ? "bg-emerald-500/15 text-emerald-300"
                                          : "bg-cyan-500/15 text-cyan-300"
                                      }`}
                                    >
                                      {isSettled ? "Settled" : isPartial ? "Partial" : isClaimable ? "Claimable" : "Open"}
                                    </span>
                                  </div>
                                  <p className="text-[10px] text-slate-400 mt-0.5">
                                    {tx.date ? new Date(tx.date).toLocaleDateString() : ""}
                                    {tx.debtDueDate ? ` · Due ${new Date(tx.debtDueDate).toLocaleDateString()}` : ""}
                                    {isPartial ? ` · ${isClaimable ? "Claimed" : "Collected"} ${formatMoney(repaid, tx.currency)}` : ""}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2 flex-shrink-0">
                                  <div className="text-right">
                                    <p className={`text-xs font-bold ${isSettled ? "line-through text-slate-500" : isClaimable ? "text-emerald-400" : "text-cyan-400"}`}>
                                      {formatMoney(isSettled ? tx.amount : remaining, tx.currency)}
                                    </p>
                                  </div>
                                  {!isSettled ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openCollectModal(tx);
                                      }}
                                      className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold transition-colors cursor-pointer ${
                                        isClaimable
                                          ? "bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-500/30 text-emerald-300"
                                          : "bg-cyan-500/20 hover:bg-cyan-500/30 border-cyan-500/30 text-cyan-300"
                                      }`}
                                    >
                                      {isClaimable ? "Claim" : "Collect"}
                                    </button>
                                  ) : (
                                    <div className="flex items-center gap-1.5">
                                      {isClaimable && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setConvertingClaimableTx(tx);
                                            setIsConvertClaimableModalOpen(true);
                                          }}
                                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 transition-colors cursor-pointer"
                                        >
                                          <Sparkles className="w-2.5 h-2.5" />
                                          Convert to Income
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setDeletingReceivableTx(tx);
                                        }}
                                        aria-label="Delete settled receivable"
                                        title="Delete settled receivable"
                                        className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-400 hover:text-red-300 transition-colors cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Transactions List */}
      <div id="spotlight-transactions-list" className="space-y-4 pt-1">
        {selectedWalletId !== "ALL" && !activeWalletPermissions.transactions.read ? (
          <div className="text-center py-16 px-4 bg-[#141519] border border-white/8 rounded-3xl max-w-sm mx-auto animate-fade-in">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 mx-auto mb-3 shadow-lg shadow-amber-500/5">
              <Lock className="w-7 h-7" />
            </div>
            <p className="text-white text-base font-bold mb-1">Access Restricted</p>
            <p className="text-xs text-slate-400 leading-relaxed">
              You do not have permission to view transactions for this wallet.
            </p>
          </div>
        ) : loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 rounded-2xl bg-white/5 animate-pulse" />
            ))}
          </div>
        ) : filteredTransactions.length === 0 ? (
          isTourPreview ? (
            /* Dummy activity feed during onboarding tour preview */
            <div className="space-y-3 pointer-events-none select-none" aria-hidden="true">
              <div className="bg-[#141519] border border-white/8 rounded-2xl overflow-hidden shadow-sm">
                <div className="flex items-center justify-between px-4 py-2.5 bg-[#171920] border-b border-white/6 text-xs text-slate-400 font-semibold">
                  <div className="flex items-center gap-2">
                    <span className="text-white font-bold text-sm">Today</span>
                    <span>• {new Date().toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
                  </div>
                  <span className="text-sky-400 font-bold">
                    +{formatMoney(viewCurrency === "IDR" ? 5300000 : 530, viewCurrency)}
                  </span>
                </div>
                <div className="divide-y divide-white/6">
                  {/* Sample 1: Income */}
                  <div className="flex items-center justify-between px-4 py-3">
                    <div className="flex items-center gap-3">
                      <CategoryIcon categoryId="INCOME" size="md" />
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-white text-xs font-semibold">Monthly Salary</p>
                        </div>
                        <p className="text-[11px] text-slate-400">Work & Salary</p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-sky-400">
                      +{formatMoney(viewCurrency === "IDR" ? 8500000 : 850, viewCurrency)}
                    </span>
                  </div>

                  {/* Sample 2: Expense */}
                  <div className="flex items-center justify-between px-4 py-3">
                    <div className="flex items-center gap-3">
                      <CategoryIcon categoryId="FOOD_BEVERAGE" size="md" />
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-white text-xs font-semibold">Weekly Groceries</p>
                        </div>
                        <p className="text-[11px] text-slate-400">Food & Dining</p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-red-400">
                      -{formatMoney(viewCurrency === "IDR" ? 650000 : 65, viewCurrency)}
                    </span>
                  </div>

                  {/* Sample 3: Expense with Issue Warning Badge */}
                  <div className="flex items-center justify-between px-4 py-3 bg-amber-500/[0.04] border-l-2 border-l-amber-400">
                    <div className="flex items-center gap-3">
                      <CategoryIcon categoryId="OTHER_EXPENSES" size="md" />
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-white text-xs font-semibold">Coffee Shop</p>
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                            <AlertTriangle className="w-2.5 h-2.5 flex-shrink-0" />
                            <span>Missing Category</span>
                          </span>
                        </div>
                        <p className="text-[11px] text-amber-400 font-semibold">• Tap to review</p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-red-400">
                      -{formatMoney(viewCurrency === "IDR" ? 45000 : 4.5, viewCurrency)}
                    </span>
                  </div>

                  {/* Sample 4: Transport */}
                  <div className="flex items-center justify-between px-4 py-3">
                    <div className="flex items-center gap-3">
                      <CategoryIcon categoryId="TRANSPORTATION" size="md" />
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-white text-xs font-semibold">Ride Sharing</p>
                        </div>
                        <p className="text-[11px] text-slate-400">Transportation</p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-red-400">
                      -{formatMoney(viewCurrency === "IDR" ? 75000 : 7.5, viewCurrency)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
          <div className="text-center py-12 text-slate-500">
            <p className="text-3xl mb-2">{showOnlyIssues ? "🎉" : "📋"}</p>
            <p className="text-sm font-medium text-slate-400">
              {showOnlyIssues ? "All transactions look good!" : "No transactions in this period"}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {showOnlyIssues
                ? "No missing categories or wallet issues found."
                : "Tap + below to add a transaction"}
            </p>
            {showOnlyIssues && (
              <button
                type="button"
                onClick={() => setShowOnlyIssues(false)}
                className="mt-3 text-xs font-bold text-[var(--color-primary-light)] hover:underline cursor-pointer"
              >
                View all transactions
              </button>
            )}
          </div>
          )
        ) : viewMode === "BY_CATEGORY" ? (
          /* View By Category */
          <div className="space-y-3">
            {groupedByCategory.map((catGroup) => (
              <div
                key={`${catGroup.category}_${catGroup.subCategory}`}
                className={`bg-[#141519] border ${
                  catGroup.isMissingOrInvalidCategory
                    ? "border-amber-500/40 shadow-[0_0_15px_rgba(245,158,11,0.08)]"
                    : "border-white/8"
                } rounded-2xl overflow-hidden shadow-sm`}
              >
                <div
                  className={`flex items-center justify-between px-4 py-3 border-b ${
                    catGroup.isMissingOrInvalidCategory
                      ? "border-amber-500/20 bg-amber-500/10"
                      : "border-white/6 bg-[#171920]"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <CategoryIcon categoryId={catGroup.category} subCategoryId={catGroup.subCategory} size="md" />
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="text-white text-sm font-bold">
                          {getCategoryDisplayName(catGroup.category, catGroup.subCategory)}
                        </p>
                        {catGroup.isMissingOrInvalidCategory && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse">
                            <AlertTriangle className="w-2.5 h-2.5" />
                            Category doesn't exist
                          </span>
                        )}
                      </div>
                      <p className="text-slate-400 text-xs">
                        {catGroup.items.length} {catGroup.items.length === 1 ? "transaction" : "transactions"}
                        {catGroup.isMissingOrInvalidCategory && " • Needs attention"}
                      </p>
                    </div>
                  </div>
                  <span className={`text-sm font-bold ${catGroup.type === "INCOME" ? "text-sky-400" : "text-red-400"}`}>
                    {catGroup.type === "INCOME" ? "+" : "-"}
                    {formatMoney(catGroup.total, viewCurrency)}
                  </span>
                </div>

                <div className="divide-y divide-white/4">
                  {catGroup.items.map((tx) => {
                    const isSelected = selectedTxIds.includes(tx._id);
                    const convertedAmt = toViewCurrency(tx);
                    const issues = getTransactionIssues(tx, wallets);
                    const isLoan = isLoanCategory(tx.category, tx.subCategory);
                    const repaid = Number(tx.debtRepaidAmount) || 0;
                    const remaining = Math.max(0, tx.amount - repaid);
                    const isDebtPaid = tx.type === "DEBT" && (repaid >= tx.amount || tx.debtStatus === "PAID");
                    const isReceivable = tx.type === "RECEIVABLE";
                    const isClaimable = isReceivable && isClaimableCategory(tx.category, tx.subCategory);
                    const isReceivableSettled = isReceivable && (repaid >= tx.amount || tx.debtStatus === "PAID");

                    return (
                      <div
                        key={tx._id}
                        onClick={() => {
                          if (isBulkDeleteMode) {
                            toggleSelectTx(tx._id);
                          } else {
                            router.push(`/transactions/${tx._id}`);
                          }
                        }}
                        className={`flex items-center justify-between px-4 py-3 hover:bg-white/5 transition-colors cursor-pointer ${
                          issues.length > 0 ? "bg-amber-500/[0.04] border-l-2 border-l-amber-400" : ""
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          {isBulkDeleteMode && (
                            <button type="button" className="text-slate-400 hover:text-white">
                              {isSelected ? (
                                <CheckSquare className="w-5 h-5 text-[var(--color-primary-light)]" />
                              ) : (
                                <Square className="w-5 h-5" />
                              )}
                            </button>
                          )}
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="text-white text-xs font-semibold">{tx.title || getCategoryDisplayName(tx.category, tx.subCategory)}</p>
                              {tx.eventName && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/20">
                                  {tx.eventName}
                                </span>
                              )}
                              {issues.map((issue) => (
                                <span
                                  key={issue.label}
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                    issue.severity === "error"
                                      ? "bg-red-500/15 text-red-300 border border-red-500/30"
                                      : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                                  }`}
                                >
                                  <AlertTriangle className="w-2.5 h-2.5 flex-shrink-0" />
                                  <span>{issue.label}</span>
                                </span>
                              ))}
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-slate-400 flex-wrap">
                              <span>{tx.date ? new Date(tx.date).toLocaleDateString() : "No date"}</span>
                              {!isReceivable && tx.withPeople && tx.withPeople.length > 0 && (
                                <span>• with {tx.withPeople.join(", ")}</span>
                              )}
                              {isReceivable && tx.debtParty && (
                                <span className={isClaimable ? "text-emerald-300/90 font-medium" : "text-cyan-300/90 font-medium"}>
                                  • {isClaimable ? "From" : "To"}: {tx.debtParty}
                                </span>
                              )}
                              {isReceivable && !isReceivableSettled && (
                                <span className="text-slate-400">
                                  • {repaid > 0 ? `${isClaimable ? "Claimed" : "Collected"} ${formatMoney(repaid, tx.currency)} · ` : ""}Remaining {formatMoney(remaining, tx.currency)}
                                </span>
                              )}
                              {isClaimable && isReceivableSettled && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setConvertingClaimableTx(tx);
                                    setIsConvertClaimableModalOpen(true);
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 transition-colors cursor-pointer"
                                >
                                  <Sparkles className="w-2.5 h-2.5" />
                                  Convert to Income
                                </button>
                              )}
                              {issues.length > 0 && (
                                <span className="text-amber-400 font-semibold">• Tap to fix</span>
                              )}
                            </div>
                            {tx.type === "DEBT" && (
                              <div className="mt-1 pt-1 border-t border-white/5 flex items-center gap-1.5 text-[11px] flex-wrap">
                                {isDebtPaid ? (
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-[var(--color-primary-light)] font-semibold flex items-center gap-1">
                                      <Check className="w-3 h-3" />
                                      <span>{isLoan ? "Fully returned" : "Fully paid"} ({formatMoney(repaid, tx.currency)})</span>
                                    </span>
                                    {!isLoan && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setConvertingTx(tx);
                                          setIsConvertModalOpen(true);
                                        }}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--color-primary-subtle)] hover:brightness-110 text-[var(--color-primary-light)] border border-[var(--color-primary-border)] transition-colors cursor-pointer"
                                      >
                                        <Sparkles className="w-2.5 h-2.5" />
                                        Convert to Expense
                                      </button>
                                    )}
                                  </div>
                                ) : repaid > 0 ? (
                                  <span className="text-amber-400/90 font-medium">
                                    {isLoan ? "Returned: " : "Paid: "}
                                    <strong className="text-white font-semibold">{formatMoney(repaid, tx.currency)}</strong>
                                    {" • "}Remaining: <strong className="text-amber-300 font-semibold">{formatMoney(remaining, tx.currency)}</strong>
                                  </span>
                                ) : (
                                  <span className="text-slate-400 text-[10px]">
                                    {isLoan ? "Loan to return" : "Debt to pay"} • Remaining: {formatMoney(tx.amount, tx.currency)}
                                  </span>
                                )}
                                {tx.debtPayments && tx.debtPayments.length > 0 && (
                                  <span className="text-slate-400 text-[10px]">
                                    • {tx.debtPayments.length} payment{tx.debtPayments.length > 1 ? "s" : ""}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="text-right flex flex-col items-end gap-1 flex-shrink-0">
                          <span
                            className={`text-xs font-bold ${
                              isDebtPaid || isReceivableSettled
                                ? "line-through text-slate-500 opacity-70"
                                : tx.type === "INCOME" || (tx.type === "DEBT" && isLoan) || isClaimable
                                ? "text-sky-400"
                                : isReceivable
                                ? "text-cyan-400"
                                : "text-red-400"
                            }`}
                          >
                            {tx.type === "INCOME" || (tx.type === "DEBT" && isLoan) || isClaimable ? "+" : "-"}
                            {formatMoney(convertedAmt, viewCurrency)}
                          </span>
                          {isReceivable && !isReceivableSettled && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openCollectModal(tx);
                              }}
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition-colors cursor-pointer ${
                                isClaimable
                                  ? "bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border-emerald-500/30"
                                  : "bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border-cyan-500/30"
                              }`}
                            >
                              {isClaimable ? "Claim" : "Collect"}
                            </button>
                          )}
                          {(isDebtPaid || isReceivableSettled) && (
                            <p className="text-[10px] text-[var(--color-primary-light)] font-bold">
                              ✓ {isReceivableSettled ? "Settled" : isLoan ? "Returned" : "Paid"}
                            </p>
                          )}
                          {tx.eventCurrency && tx.eventCurrency !== tx.currency && rates && Object.keys(rates).length > 0 && (
                            <p className="text-[10px] text-amber-300/80 font-medium">
                              {formatMoney(convertCurrency(tx.amount, tx.currency, tx.eventCurrency, rates), tx.eventCurrency)}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : (
          /* View By Day */
          groupedByDay.map(([dayKey, group]) => {
            const { dayNumber, dayName, monthYear } = getDayHeading(group.date);

            return (
              <div
                key={dayKey}
                className="bg-[#141519] border border-white/8 rounded-2xl overflow-hidden shadow-sm"
              >
                {/* Day Header */}
                <div className="flex items-center justify-between px-4 py-3 border-b border-white/6 bg-[#171920]">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl font-extrabold text-white tracking-tight">
                      {dayNumber}
                    </span>
                    <div>
                      <p className="text-white text-xs font-bold leading-tight">{dayName}</p>
                      <p className="text-slate-400 text-[11px] leading-tight">{monthYear}</p>
                    </div>
                  </div>

                  <span
                    className={`text-sm font-bold ${
                      group.netDay >= 0 ? "text-slate-200" : "text-white"
                    }`}
                  >
                    {group.netDay >= 0 ? "+" : ""}
                    {formatMoney(group.netDay, viewCurrency)}
                  </span>
                </div>

                {/* Day Transactions */}
                <div className="divide-y divide-white/4">
                  {group.items.map((tx) => {
                    const isExpense = tx.type === "EXPENSE";
                    const isIncome = tx.type === "INCOME";
                    const isLoan = isLoanCategory(tx.category, tx.subCategory);
                    const repaid = Number(tx.debtRepaidAmount) || 0;
                    const remaining = Math.max(0, tx.amount - repaid);
                    const isDebtPaid = tx.type === "DEBT" && (repaid >= tx.amount || tx.debtStatus === "PAID");
                    const isReceivable = tx.type === "RECEIVABLE";
                    const isClaimable = isReceivable && isClaimableCategory(tx.category, tx.subCategory);
                    const isReceivableSettled = isReceivable && (repaid >= tx.amount || tx.debtStatus === "PAID");

                    const convertedAmt = toViewCurrency(tx);
                    const normTxCurr = tx.currency === "NTD" ? "TWD" : tx.currency;
                    const normViewCurr = viewCurrency === "NTD" ? "TWD" : viewCurrency;
                    const showOriginal = normTxCurr !== normViewCurr;
                    const isSelected = selectedTxIds.includes(tx._id);
                    const issues = getTransactionIssues(tx, wallets);

                    return (
                      <div
                        key={tx._id}
                        onClick={() => {
                          if (isBulkDeleteMode) {
                            toggleSelectTx(tx._id);
                          } else {
                            router.push(`/transactions/${tx._id}`);
                          }
                        }}
                        className={`flex items-center justify-between px-4 py-3 hover:bg-white/5 transition-colors cursor-pointer ${
                          issues.length > 0 ? "bg-amber-500/[0.04] border-l-2 border-l-amber-400" : ""
                        }`}
                      >
                        <div className="flex items-center gap-3.5">
                          {isBulkDeleteMode && (
                            <button type="button" className="text-slate-400 hover:text-white">
                              {isSelected ? (
                                <CheckSquare className="w-5 h-5 text-[var(--color-primary-light)]" />
                              ) : (
                                <Square className="w-5 h-5" />
                              )}
                            </button>
                          )}
                          <CategoryIcon
                            categoryId={tx.category}
                            subCategoryId={tx.subCategory}
                            size="md"
                          />
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="text-white text-sm font-semibold">
                                {getCategoryDisplayName(tx.category, tx.subCategory)}
                              </p>
                              {tx.eventName && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/20">
                                  {tx.eventName}
                                </span>
                              )}
                              {issues.map((issue) => (
                                <span
                                  key={issue.label}
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                    issue.severity === "error"
                                      ? "bg-red-500/15 text-red-300 border border-red-500/30"
                                      : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                                  }`}
                                >
                                  <AlertTriangle className="w-2.5 h-2.5 flex-shrink-0" />
                                  <span>{issue.label}</span>
                                </span>
                              ))}
                            </div>
                            {tx.title &&
                              tx.title !== getCategoryDisplayName(tx.category, tx.subCategory) &&
                              !(isReceivable && tx.debtParty && tx.title.trim().toLowerCase() === `lent to ${tx.debtParty.trim().toLowerCase()}`) && (
                                <p className="text-slate-400 text-xs truncate max-w-[170px]">
                                  {tx.title}
                                </p>
                              )}
                            {!isReceivable && tx.withPeople && tx.withPeople.length > 0 && (
                              <p className="text-[11px] text-slate-400">
                                with {tx.withPeople.join(", ")}
                              </p>
                            )}
                            {issues.length > 0 && (
                              <p className="text-[11px] text-amber-400 font-semibold flex items-center gap-1 mt-0.5">
                                <span>Tap to fix this transaction</span>
                              </p>
                            )}
                            {isReceivable && (tx.debtParty || !isReceivableSettled) && (
                              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] flex-wrap">
                                {tx.debtParty && (
                                  <span className={isClaimable ? "text-emerald-300/90 font-medium" : "text-cyan-300/90 font-medium"}>
                                    {isClaimable ? "From" : "To"}: {tx.debtParty}
                                  </span>
                                )}
                                {!isReceivableSettled && (
                                  <span className="text-slate-400">
                                    {tx.debtParty ? "• " : ""}
                                    {repaid > 0
                                      ? `${isClaimable ? "Claimed" : "Collected"} ${formatMoney(repaid, tx.currency)} · Remaining ${formatMoney(remaining, tx.currency)}`
                                      : `Remaining ${formatMoney(remaining, tx.currency)}`}
                                  </span>
                                )}
                                {isClaimable && isReceivableSettled && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setConvertingClaimableTx(tx);
                                      setIsConvertClaimableModalOpen(true);
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 transition-colors cursor-pointer"
                                  >
                                    <Sparkles className="w-2.5 h-2.5" />
                                    Convert to Income
                                  </button>
                                )}
                                {isClaimable && isReceivableSettled && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setConvertingClaimableTx(tx);
                                      setIsConvertClaimableModalOpen(true);
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 transition-colors cursor-pointer"
                                  >
                                    <Sparkles className="w-2.5 h-2.5" />
                                    Convert to Income
                                  </button>
                                )}
                              </div>
                            )}
                            {tx.type === "DEBT" && (
                              <div className="mt-1 pt-1 border-t border-white/5 flex items-center gap-1.5 text-[11px] flex-wrap">
                                {isDebtPaid ? (
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-[var(--color-primary-light)] font-semibold flex items-center gap-1">
                                      <Check className="w-3 h-3" />
                                      <span>{isLoan ? "Fully returned" : "Fully paid"} ({formatMoney(repaid, tx.currency)})</span>
                                    </span>
                                    {!isLoan && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setConvertingTx(tx);
                                          setIsConvertModalOpen(true);
                                        }}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--color-primary-subtle)] hover:brightness-110 text-[var(--color-primary-light)] border border-[var(--color-primary-border)] transition-colors cursor-pointer"
                                      >
                                        <Sparkles className="w-2.5 h-2.5" />
                                        Convert to Expense
                                      </button>
                                    )}
                                  </div>
                                ) : repaid > 0 ? (
                                  <span className="text-amber-400/90 font-medium">
                                    {isLoan ? "Returned: " : "Paid: "}
                                    <strong className="text-white font-semibold">{formatMoney(repaid, tx.currency)}</strong>
                                    {" • "}Remaining: <strong className="text-amber-300 font-semibold">{formatMoney(remaining, tx.currency)}</strong>
                                  </span>
                                ) : (
                                  <span className="text-slate-400 text-[10px]">
                                    {isLoan ? "Loan to return" : "Debt to pay"} • Remaining: {formatMoney(tx.amount, tx.currency)}
                                  </span>
                                )}
                                {tx.debtPayments && tx.debtPayments.length > 0 && (
                                  <span className="text-slate-400 text-[10px]">
                                    • {tx.debtPayments.length} payment{tx.debtPayments.length > 1 ? "s" : ""}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="text-right flex flex-col items-end gap-1 flex-shrink-0">
                          <p
                            className={`text-sm font-bold tracking-tight ${
                              isDebtPaid || isReceivableSettled
                                ? "line-through text-slate-500 opacity-70"
                                : isIncome || (tx.type === "DEBT" && isLoan) || isClaimable
                                ? "text-sky-400"
                                : isReceivable
                                ? "text-cyan-400"
                                : isExpense
                                ? "text-red-400"
                                : "text-amber-400"
                            }`}
                          >
                            {isIncome || (tx.type === "DEBT" && isLoan) || isClaimable ? "+" : isExpense || isReceivable ? "-" : ""}
                            {formatMoney(convertedAmt, viewCurrency)}
                          </p>
                          {isReceivable && !isReceivableSettled && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openCollectModal(tx);
                              }}
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition-colors cursor-pointer ${
                                isClaimable
                                  ? "bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border-emerald-500/30"
                                  : "bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border-cyan-500/30"
                              }`}
                            >
                              {isClaimable ? "Claim" : "Collect"}
                            </button>
                          )}
                          {(isDebtPaid || isReceivableSettled) && (
                            <p className="text-[10px] text-[var(--color-primary-light)] font-bold">
                              ✓ {isReceivableSettled ? "Settled" : isLoan ? "Returned" : "Paid"}
                            </p>
                          )}
                          {showOriginal && (
                            <p className="text-[10px] text-slate-500">
                              {isExpense || (isReceivable && !isClaimable) ? "-" : isIncome || (tx.type === "DEBT" && isLoan) || isClaimable ? "+" : ""}
                              {formatMoney(tx.amount, tx.currency)}
                            </p>
                          )}
                          {tx.eventCurrency && tx.eventCurrency !== tx.currency && rates && Object.keys(rates).length > 0 && (
                            <p className="text-[10px] text-amber-300/80 font-medium">
                              {formatMoney(convertCurrency(tx.amount, tx.currency, tx.eventCurrency, rates), tx.eventCurrency)}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Bulk Delete Floating Button */}
      {isBulkDeleteMode && selectedTxIds.length > 0 && (
        <div className="fixed bottom-20 left-4 right-4 max-w-lg mx-auto z-[60] animate-fade-in">
          <button
            onClick={() => setShowBulkDeleteConfirm(true)}
            className="w-full py-3.5 bg-red-600 hover:bg-red-500 text-white font-bold text-sm rounded-2xl shadow-2xl flex items-center justify-center gap-2 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete Selected ({selectedTxIds.length})</span>
          </button>
        </div>
      )}

      {/* Share Wallet Modal */}
      <ShareWalletModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        wallet={selectedWallet || (wallets[0] ?? null)}
        onUpdated={fetchWallets}
      />

      {/* Bulk Delete Confirmation Modal */}
      {showBulkDeleteConfirm && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/80 backdrop-blur-sm"
            onClick={() => setShowBulkDeleteConfirm(false)}
          />
          <div className="relative z-10 w-full max-w-sm bg-[#1a1c24] border border-white/10 rounded-3xl p-6 shadow-2xl text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-red-500/10 text-red-400 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-white text-base font-bold">Delete {selectedTxIds.length} transaction{selectedTxIds.length !== 1 ? "s" : ""}?</h3>
              <p className="text-slate-400 text-xs mt-1">
                These transactions will be permanently removed and wallet balances will be rolled back.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowBulkDeleteConfirm(false)}
                className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBulkDelete}
                className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition-colors shadow-lg shadow-red-600/30"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Settled Receivable Confirmation Modal */}
      {deletingReceivableTx && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/80 backdrop-blur-sm"
            onClick={() => !isDeletingReceivable && setDeletingReceivableTx(null)}
          />
          <div className="relative z-10 w-full max-w-sm bg-[#1a1c24] border border-white/10 rounded-3xl p-6 shadow-2xl text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-red-500/10 text-red-400 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-white text-base font-bold">Delete settled receivable?</h3>
              <p className="text-slate-400 text-xs mt-1">
                This receivable will be permanently removed and wallet balances will be rolled back.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                disabled={isDeletingReceivable}
                onClick={() => setDeletingReceivableTx(null)}
                className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingReceivable}
                onClick={handleDeleteReceivable}
                className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition-colors shadow-lg shadow-red-600/30 cursor-pointer disabled:opacity-50"
              >
                {isDeletingReceivable ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Celebratory Confetti & Toast */}
      {showCelebration && (
        <ConfettiEffect
          duration={3800}
          particleCount={140}
          onComplete={() => setShowCelebration(false)}
        />
      )}

      {showCelebrationToast && (
        <div
          className="fixed top-[calc(1.5rem+env(safe-area-inset-top,0px))] left-1/2 -translate-x-1/2 z-[80] w-[calc(100vw-32px)] max-w-md sm:w-auto flex items-center gap-3.5 px-4 sm:px-5 py-3 rounded-2xl bg-[#1a1c24]/95 border border-[var(--color-primary-border)] text-[var(--color-primary-light)] shadow-2xl backdrop-blur-xl animate-fade-in"
          style={{
            boxShadow: "0 12px 30px -6px var(--color-primary-glow, rgba(0,0,0,0.5))",
          }}
        >
          <div className="w-9 h-9 rounded-full bg-[var(--color-primary-subtle)] border border-[var(--color-primary-border)] flex-shrink-0 flex items-center justify-center text-base">
            🎉
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs sm:text-sm font-bold text-white tracking-wide">
              You&apos;re all set! Onboarding Complete
            </p>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
              Tap the <span className="text-[var(--color-primary-light)] font-semibold">?</span> icon anytime if you need a walkthrough.
            </p>
          </div>
        </div>
      )}

      {/* Onboarding Spotlight Tour */}
      <OnboardingSpotlight
        isOpen={tourOpen}
        steps={ONBOARDING_STEPS}
        currentStep={currentTourStep}
        onNext={handleNextTourStep}
        onPrev={handlePrevTourStep}
        onClose={() => setTourOpen(false)}
        onComplete={handleCompleteTour}
        padding={10}
      />

      {/* Collect / Claim Receivable Modal */}
      {collectingTx && (() => {
        const isCollectingClaimable = isClaimableCategory(collectingTx.category, collectingTx.subCategory);
        const remainingCollectAmt = Math.max(0, collectingTx.amount - (Number(collectingTx.debtRepaidAmount) || 0));
        const selectedCollectWallet = wallets.find((w) => w._id === collectWalletId) || wallets[0];
        const selectedWalletMeta = selectedCollectWallet
          ? CURRENCY_INFO[selectedCollectWallet.currency as SupportedCurrency]
          : null;

        return (
          <div className="fixed inset-0 z-[85] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
            <div className="w-full max-w-md bg-[#14161c] border border-white/10 rounded-3xl p-5 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-white">
                    {isCollectingClaimable ? "Claim Receivable" : "Collect / Mark Repaid"}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    From {collectingTx.debtParty || collectingTx.withPeople?.[0] || (isCollectingClaimable ? "Source" : "Borrower")} · Remaining{" "}
                    <strong className={isCollectingClaimable ? "text-emerald-300" : "text-cyan-300"}>
                      {formatMoney(remainingCollectAmt, collectingTx.currency)}
                    </strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsCollectKeypadOpen(false);
                    setIsCollectWalletDropdownOpen(false);
                    setCollectingTx(null);
                  }}
                  className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCollectSubmit} className="space-y-3.5">
                {/* Amount with Custom Keypad */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-semibold text-slate-400">
                      {isCollectingClaimable ? "Amount Claimed" : "Amount Collected"} ({getCurrencyDisplayCode(collectingTx.currency)})
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setCollectAmount(String(remainingCollectAmt));
                        setIsCollectKeypadOpen(true);
                      }}
                      className="text-[10px] font-bold text-cyan-300 hover:underline cursor-pointer"
                    >
                      Full Remaining
                    </button>
                  </div>
                  <div
                    onClick={() => {
                      setIsCollectWalletDropdownOpen(false);
                      setIsCollectKeypadOpen(true);
                    }}
                    className={`bg-[#1a1c22] border rounded-2xl px-3.5 py-3 flex items-center gap-2.5 cursor-text transition-colors ${
                      isCollectKeypadOpen ? "border-cyan-400/60" : "border-white/10"
                    }`}
                  >
                    <span className="px-2 py-0.5 rounded-lg bg-white/10 text-slate-300 text-[11px] font-bold flex-shrink-0">
                      {getCurrencyDisplayCode(collectingTx.currency)}
                    </span>
                    <div className="flex-1 relative">
                      <input
                        type="text"
                        inputMode="none"
                        readOnly
                        value={formatCollectDisplayAmount(collectAmount)}
                        placeholder="0"
                        className="w-full bg-transparent text-xl font-bold text-white outline-none placeholder-slate-600 cursor-text select-none"
                      />
                      {isCollectKeypadOpen && (
                        <span className="absolute right-0 top-1/2 -translate-y-1/2 w-0.5 h-6 bg-cyan-400 animate-pulse rounded-full" />
                      )}
                    </div>
                  </div>
                </div>

                {/* Custom Wallet Dropdown */}
                <div className="relative" ref={collectWalletDropdownRef}>
                  <label className="text-[11px] font-semibold text-slate-400 block mb-1">
                    Deposit Into Wallet
                  </label>
                  <div
                    onClick={() => {
                      setIsCollectKeypadOpen(false);
                      setIsCollectWalletDropdownOpen((v) => !v);
                    }}
                    className="bg-[#1a1c22] border border-white/10 hover:border-white/20 rounded-2xl p-3 flex items-center justify-between cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <WalletTypeIcon type={selectedCollectWallet?.type} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {selectedWalletMeta && (
                            <CurrencyFlag
                              flag={selectedWalletMeta.flag}
                              code={selectedCollectWallet?.currency}
                              className="text-xs"
                            />
                          )}
                          <p className="text-white font-semibold text-sm truncate">
                            {selectedCollectWallet?.name || "Select wallet"}
                          </p>
                        </div>
                        {selectedCollectWallet && (
                          <p className="text-[11px] text-slate-400">
                            {getCurrencyDisplayCode(selectedCollectWallet.currency)} · {formatMoney(selectedCollectWallet.balance, selectedCollectWallet.currency)}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 text-cyan-300 text-xs font-semibold px-2.5 py-1 rounded-xl bg-white/5">
                      <span>Change</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-200 ${
                          isCollectWalletDropdownOpen ? "rotate-180" : ""
                        }`}
                      />
                    </div>
                  </div>

                  {isCollectWalletDropdownOpen && (
                    <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-[95] glass-popup bg-[#1c1d27] border border-white/10 rounded-2xl shadow-2xl overflow-hidden animate-fade-in max-h-56 overflow-y-auto">
                      {wallets.map((w) => {
                        const isActive = collectWalletId === w._id;
                        const meta = CURRENCY_INFO[w.currency as SupportedCurrency];
                        return (
                          <button
                            key={w._id}
                            type="button"
                            onClick={() => {
                              setCollectWalletId(w._id);
                              setIsCollectWalletDropdownOpen(false);
                            }}
                            className={`w-full flex items-center justify-between px-4 py-3 text-sm transition-colors cursor-pointer ${
                              isActive
                                ? "bg-cyan-500/15 text-cyan-300"
                                : "text-slate-300 hover:bg-white/5"
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <CurrencyFlag
                                flag={meta?.flag ?? "💳"}
                                code={w.currency}
                                className="text-base"
                              />
                              <div className="text-left min-w-0">
                                <p className="font-semibold text-sm truncate">{w.name}</p>
                                <p className="text-[11px] text-slate-400">
                                  {getCurrencyDisplayCode(w.currency)} · {formatMoney(w.balance, w.currency)}
                                </p>
                              </div>
                            </div>
                            {isActive && <Check className="w-4 h-4 text-cyan-300 flex-shrink-0 ml-2" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-400 block mb-1">
                    Note (optional)
                  </label>
                  <input
                    type="text"
                    placeholder={isCollectingClaimable ? "e.g. Salary received, refund credited" : "e.g. Partial transfer, cash repaid"}
                    value={collectNote}
                    onFocus={() => setIsCollectKeypadOpen(false)}
                    onChange={(e) => setCollectNote(e.target.value)}
                    className="w-full bg-[#1a1c22] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-cyan-400/50"
                  />
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsCollectKeypadOpen(false);
                      setIsCollectWalletDropdownOpen(false);
                      setCollectingTx(null);
                    }}
                    className="flex-1 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingCollect}
                    className={`flex-1 py-2.5 rounded-xl text-slate-950 text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer ${
                      isCollectingClaimable ? "bg-emerald-500 hover:bg-emerald-400" : "bg-cyan-500 hover:bg-cyan-400"
                    }`}
                  >
                    {submittingCollect ? "Saving..." : isCollectingClaimable ? "Claim Receivable" : "Collect / Mark Repaid"}
                  </button>
                </div>
              </form>
            </div>

            <CustomKeypadDrawer
              isOpen={isCollectKeypadOpen}
              onClose={() => setIsCollectKeypadOpen(false)}
              title="Amount"
              currencyCode={getCurrencyDisplayCode(collectingTx.currency)}
              displayValue={formatCollectDisplayAmount(collectAmount) || "0"}
              value={collectAmount.replace(/,/g, "")}
              onChange={(val) => setCollectAmount(val)}
              onSubmit={() => {
                if (/[+\-×÷*/]/.test(collectAmount)) {
                  setCollectAmount(safeEvaluateMath(collectAmount.replace(/,/g, "")));
                } else {
                  setIsCollectKeypadOpen(false);
                }
              }}
            />
          </div>
        );
      })()}

      {/* Convert Paid Debt Modal */}
      {convertingTx && (
        <ConvertDebtModal
          isOpen={isConvertModalOpen}
          onClose={() => {
            setIsConvertModalOpen(false);
            setConvertingTx(null);
          }}
          transaction={convertingTx as any}
          onConverted={(updatedTx) => {
            setTransactions((prev) =>
              prev.map((t) => (t._id === updatedTx._id ? { ...t, ...updatedTx } : t))
            );
            toast("Debt successfully converted to expense transaction!", "success");
            if (typeof window !== "undefined") {
              window.dispatchEvent(new Event("transaction-added"));
            }
            router.refresh();
          }}
        />
      )}

      {/* Convert Claimed Receivable Modal */}
      {convertingClaimableTx && (
        <ConvertClaimableModal
          isOpen={isConvertClaimableModalOpen}
          onClose={() => {
            setIsConvertClaimableModalOpen(false);
            setConvertingClaimableTx(null);
          }}
          transaction={convertingClaimableTx as any}
          onConverted={(updatedTx) => {
            setTransactions((prev) =>
              prev.map((t) => (t._id === updatedTx._id ? { ...t, ...updatedTx } : t))
            );
            toast("Claimable successfully converted to income transaction!", "success");
            if (typeof window !== "undefined") {
              window.dispatchEvent(new Event("transaction-added"));
            }
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
