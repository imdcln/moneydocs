"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { motion, AnimatePresence, Reorder, useDragControls } from "framer-motion";
import {
  ArrowLeft,
  Plus,
  Trash2,
  Wallet as WalletIcon,
  ChevronDown,
  MoreVertical,
  Check,
  Star,
  ArrowRightLeft,
  Edit3,
  Archive,
  Sliders,
  LogOut,
  GripVertical,
  AlertTriangle,
  X,
} from "lucide-react";
import {
  formatMoney,
  formatThousands,
  SUPPORTED_CURRENCIES,
  getCurrencyDisplayCode,
  CURRENCY_INFO,
  SupportedCurrency,
} from "@/lib/currency";
import WalletTypeIcon from "@/components/ui/WalletTypeIcon";
import { WALLET_TYPE_OPTIONS, getWalletTypeConfig } from "@/lib/walletTypes";
import CustomKeypad, { formatKeypadDisplay, safeEvaluateMath } from "@/components/admin/CustomKeypad";
import { useToast } from "@/components/ui/Toast";
import CurrencyFlag from "@/components/admin/CurrencyFlag";
import PageLoading from "@/components/ui/PageLoading";
import { getCache, setCache, CACHE_KEYS, CACHE_TTL } from "@/lib/clientCache";
import { useWalletContext } from "@/hooks/useWalletContext";
import { useLanguage } from "@/context/LanguageContext";

interface WalletItem {
  _id: string;
  name: string;
  type: string;
  balance: number;
  currency: string;
  icon?: string;
  isDefault?: boolean;
  excludeFromTotal?: boolean;
  excludeFromReport?: boolean;
  archived?: boolean;
  order?: number;
  userId?: string;
  ownerEmail?: string;
  ownerName?: string;
}

const TYPE_DEFAULT_ICONS: Record<string, string> = {
  CASH: "💵",
  BANK: "🏦",
  E_WALLET: "📱",
  INVESTMENT: "📈",
  OTHER: "💳",
};

function WalletRowBody({
  wallet,
  currentUserEmail,
  dragHandle,
  onOpenMenu,
  onSelectWallet,
}: {
  wallet: WalletItem;
  currentUserEmail: string;
  dragHandle?: React.ReactNode;
  onOpenMenu: (walletId: string, rect: DOMRect) => void;
  onSelectWallet: (walletId: string) => void;
}) {
  const isMember = Boolean(
    wallet.ownerEmail &&
      currentUserEmail &&
      wallet.ownerEmail.toLowerCase() !== currentUserEmail.toLowerCase()
  );
  const ownerDisplayName =
    wallet.ownerName || (wallet.ownerEmail ? wallet.ownerEmail.split("@")[0] : "Owner");
  const typeConfig = getWalletTypeConfig(wallet.type);

  return (
    <>
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        {dragHandle}

        <div
          onClick={() => onSelectWallet(wallet._id)}
          className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer group"
        >
          <WalletTypeIcon type={wallet.type} size="lg" />

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <p className="text-white font-bold text-sm truncate group-hover:text-[var(--color-primary-light)] transition-colors">
                {wallet.name}
              </p>
              {wallet.isDefault && (
                <span className="text-[10px] bg-[var(--color-primary-subtle)] text-[var(--color-primary-light)] border border-[var(--color-primary-border)] px-2 py-0.5 rounded-full font-bold">
                  Default
                </span>
              )}
              {isMember && (
                <span className="text-[10px] bg-purple-500/20 text-purple-300 border border-purple-500/30 px-2 py-0.5 rounded-full font-medium">
                  {ownerDisplayName}&apos;s wallet
                </span>
              )}
              {wallet.excludeFromTotal && (
                <span className="text-[10px] bg-white/5 text-slate-400 border border-white/10 px-1.5 py-0.5 rounded-full font-medium">
                  Excluded
                </span>
              )}
            </div>
            <p className="text-slate-400 text-xs mt-0.5">
              {typeConfig.label} · {getCurrencyDisplayCode(wallet.currency)}
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 flex-shrink-0 ml-2">
        <div
          onClick={() => onSelectWallet(wallet._id)}
          className="text-right cursor-pointer"
        >
          <p className="text-white font-extrabold text-sm tracking-tight">
            {formatMoney(wallet.balance, wallet.currency)}
          </p>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            const rect = e.currentTarget.getBoundingClientRect();
            onOpenMenu(wallet._id, rect);
          }}
          className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          aria-label="Wallet options"
        >
          <MoreVertical className="w-4 h-4" />
        </button>
      </div>
    </>
  );
}

function DraggableWalletRow({
  wallet,
  currentUserEmail,
  canDrag,
  onOpenMenu,
  onSelectWallet,
}: {
  wallet: WalletItem;
  currentUserEmail: string;
  canDrag: boolean;
  onOpenMenu: (walletId: string, rect: DOMRect) => void;
  onSelectWallet: (walletId: string) => void;
}) {
  const dragControls = useDragControls();

  return (
    <Reorder.Item
      value={wallet}
      id={wallet._id}
      dragListener={false}
      dragControls={dragControls}
      className="relative flex items-center justify-between p-4 rounded-2xl bg-[#16171b] border border-white/6 hover:border-white/15 transition-colors select-none"
      whileDrag={{
        scale: 1.02,
        boxShadow: "0 12px 28px rgba(0, 0, 0, 0.6), 0 0 0 1px var(--color-primary, #6366f1)",
        zIndex: 50,
        backgroundColor: "#22252e",
      }}
    >
      <WalletRowBody
        wallet={wallet}
        currentUserEmail={currentUserEmail}
        onOpenMenu={onOpenMenu}
        onSelectWallet={onSelectWallet}
        dragHandle={
          canDrag ? (
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                dragControls.start(e);
              }}
              className="cursor-grab active:cursor-grabbing p-1.5 -ml-1.5 text-slate-500 hover:text-slate-200 transition-colors touch-none flex-shrink-0"
              aria-label="Drag to reorder"
              title="Drag to reorder"
            >
              <GripVertical className="w-4 h-4" />
            </button>
          ) : undefined
        }
      />
    </Reorder.Item>
  );
}

export default function WalletsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { tr } = useLanguage();
  const { refreshWallets, setWallets: setContextWallets } = useWalletContext();

  const [activeTab, setActiveTab] = useState<"ACTIVE" | "ARCHIVED">("ACTIVE");
  const [wallets, setWallets] = useState<WalletItem[]>(() => {
    if (typeof window !== "undefined") {
      const cached = getCache<WalletItem[]>(CACHE_KEYS.WALLETS);
      if (cached && Array.isArray(cached) && cached.length > 0) return cached;
    }
    return [];
  });
  const [loading, setLoading] = useState(() => {
    if (typeof window !== "undefined") {
      const cached = getCache<WalletItem[]>(CACHE_KEYS.WALLETS);
      if (cached && Array.isArray(cached) && cached.length > 0) return false;
    }
    return true;
  });

  // Current user info for owner detection
  const [currentUserEmail, setCurrentUserEmail] = useState("");
  const [currentUserId, setCurrentUserId] = useState("");

  // Add wallet modal states
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState("CASH");
  const [balance, setBalance] = useState("");
  const [currency, setCurrency] = useState("IDR");
  const [saving, setSaving] = useState(false);

  const [isCreateTypeDropdownOpen, setIsCreateTypeDropdownOpen] = useState(false);
  const [isCreateCurrencyDropdownOpen, setIsCreateCurrencyDropdownOpen] = useState(false);
  const [isKeypadOpen, setIsKeypadOpen] = useState(false);
  const createTypeDropdownRef = useRef<HTMLDivElement>(null);
  const createCurrencyDropdownRef = useRef<HTMLDivElement>(null);

  // 3-dot dropdown menu state
  const [activeMenuWalletId, setActiveMenuWalletId] = useState<string | null>(null);
  const [menuPosition, setMenuPosition] = useState<{ top: number; right: number } | null>(null);

  // Confirm delete / leave state
  const [confirmDelete, setConfirmDelete] = useState<{
    open: boolean;
    walletId: string;
    walletName: string;
  }>({ open: false, walletId: "", walletName: "" });

  const [confirmLeave, setConfirmLeave] = useState<{
    open: boolean;
    walletId: string;
    walletName: string;
  }>({ open: false, walletId: "", walletName: "" });

  const syncWallets = (updated: WalletItem[]) => {
    setWallets(updated);
    setCache(CACHE_KEYS.WALLETS, updated, CACHE_TTL.WALLETS);
    setContextWallets(updated);
    refreshWallets();
  };

  useEffect(() => {
    Promise.all([
      fetch("/api/finance/user")
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null) as Promise<{
        user?: { id?: string; email?: string; baseCurrency?: string };
      } | null>,
      fetch("/api/finance/wallets", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null) as Promise<{ wallets?: WalletItem[] } | null>,
    ]).then(([userData, walletData]) => {
      if (userData?.user?.id) setCurrentUserId(userData.user.id);
      if (userData?.user?.email) setCurrentUserEmail(userData.user.email);
      if (userData?.user?.baseCurrency) setCurrency(userData.user.baseCurrency);

      if (Array.isArray(walletData?.wallets)) {
        setWallets(walletData.wallets);
        setCache(CACHE_KEYS.WALLETS, walletData.wallets, CACHE_TTL.WALLETS);
      }
      setLoading(false);
    });

    const onTxChanged = () => {
      fetch("/api/finance/wallets")
        .then((r) => (r.ok ? r.json() : null))
        .then((walletData) => {
          if (Array.isArray(walletData?.wallets)) {
            setWallets(walletData.wallets);
            setCache(CACHE_KEYS.WALLETS, walletData.wallets, CACHE_TTL.WALLETS);
          }
        })
        .catch(() => {});
    };
    window.addEventListener("transaction-added", onTxChanged);
    return () => window.removeEventListener("transaction-added", onTxChanged);
  }, []);

  useEffect(() => {
    const handler = (e: MouseEvent | TouchEvent) => {
      if (
        createTypeDropdownRef.current &&
        !createTypeDropdownRef.current.contains(e.target as Node)
      ) {
        setIsCreateTypeDropdownOpen(false);
      }
      if (
        createCurrencyDropdownRef.current &&
        !createCurrencyDropdownRef.current.contains(e.target as Node)
      ) {
        setIsCreateCurrencyDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    document.addEventListener("touchstart", handler);
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("touchstart", handler);
    };
  }, []);

  const sortedWallets = [...wallets].sort((a, b) => {
    if (a.archived && !b.archived) return 1;
    if (!a.archived && b.archived) return -1;
    if (a.isDefault && !b.isDefault) return -1;
    if (!a.isDefault && b.isDefault) return 1;
    return (a.order ?? 0) - (b.order ?? 0);
  });

  const activeWallets = sortedWallets.filter((w) => !w.archived);
  const archivedWallets = sortedWallets.filter((w) => Boolean(w.archived));
  const displayedWallets = activeTab === "ACTIVE" ? activeWallets : archivedWallets;
  const defaultWallets = displayedWallets.filter((w) => Boolean(w.isDefault));
  const draggableWallets = displayedWallets.filter((w) => !w.isDefault);

  const reorderTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingWalletIdsRef = useRef<string[] | null>(null);

  const persistWalletOrder = useCallback(
    async (walletIds: string[]) => {
      try {
        const res = await fetch("/api/finance/wallets/reorder", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ walletIds }),
          keepalive: true,
        });
        if (!res.ok) {
          throw new Error("Failed to save wallet order");
        }
      } catch {
        toast("Failed to save wallet order", "error");
      }
    },
    [toast]
  );

  useEffect(() => {
    return () => {
      if (reorderTimerRef.current) {
        clearTimeout(reorderTimerRef.current);
        reorderTimerRef.current = null;
        if (pendingWalletIdsRef.current) {
          const ids = pendingWalletIdsRef.current;
          pendingWalletIdsRef.current = null;
          void persistWalletOrder(ids);
        }
      }
    };
  }, [persistWalletOrder]);

  const handleReorder = (newOrder: WalletItem[]) => {
    const otherWallets =
      activeTab === "ACTIVE"
        ? sortedWallets.filter((w) => Boolean(w.archived))
        : sortedWallets.filter((w) => !w.archived);

    const activeOrdered = [...defaultWallets, ...newOrder];
    const mergedRaw =
      activeTab === "ACTIVE"
        ? [...activeOrdered, ...otherWallets]
        : [...otherWallets, ...activeOrdered];
    const merged = mergedRaw.map((w, index) => ({ ...w, order: index }));

    setWallets(merged);
    setCache(CACHE_KEYS.WALLETS, merged, CACHE_TTL.WALLETS);
    setContextWallets(merged);

    const walletIds = merged.map((w) => w._id);
    pendingWalletIdsRef.current = walletIds;
    if (reorderTimerRef.current) {
      clearTimeout(reorderTimerRef.current);
    }
    reorderTimerRef.current = setTimeout(() => {
      reorderTimerRef.current = null;
      const idsToSave = pendingWalletIdsRef.current;
      pendingWalletIdsRef.current = null;
      if (idsToSave) {
        void persistWalletOrder(idsToSave);
      }
    }, 200);
  };

  const handleCreate = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/finance/wallets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          type,
          currency,
          balance: parseFloat(safeEvaluateMath(balance || "0").replace(/,/g, "")) || 0,
          icon: TYPE_DEFAULT_ICONS[type] || "💳",
        }),
      });

      if (res.ok) {
        const data = await res.json();
        syncWallets([...wallets, data.wallet]);
        setName("");
        setBalance("");
        setType("CASH");
        setIsAddModalOpen(false);
        setIsCreateTypeDropdownOpen(false);
        setIsCreateCurrencyDropdownOpen(false);
        setIsKeypadOpen(false);
        setActiveTab("ACTIVE");
        toast("Wallet created successfully", "success");
      } else {
        toast("Failed to create wallet", "error");
      }
    } catch {
      toast("Error creating wallet", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (walletId: string) => {
    try {
      const res = await fetch("/api/finance/wallets", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: walletId, isDefault: true }),
      });

      if (res.ok) {
        const updated = wallets.map((w) => ({
          ...w,
          isDefault: w._id === walletId,
        }));
        syncWallets(updated);
        toast("Default wallet updated", "success");
      } else {
        toast("Failed to set default wallet", "error");
      }
    } catch {
      toast("Error setting default wallet", "error");
    }
  };

  const handleToggleArchive = async (wallet: WalletItem) => {
    try {
      const res = await fetch("/api/finance/wallets", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: wallet._id, archived: !wallet.archived }),
      });

      if (res.ok) {
        const updated = wallets.map((w) =>
          w._id === wallet._id ? { ...w, archived: !w.archived } : w
        );
        syncWallets(updated);
        toast(wallet.archived ? "Wallet unarchived" : "Wallet archived", "success");
      } else {
        toast("Failed to update wallet", "error");
      }
    } catch {
      toast("Error updating wallet", "error");
    }
  };

  const handleDeleteConfirmed = async () => {
    const { walletId } = confirmDelete;
    setConfirmDelete({ open: false, walletId: "", walletName: "" });
    try {
      const res = await fetch(`/api/finance/wallets?id=${walletId}`, {
        method: "DELETE",
      });

      if (res.ok) {
        syncWallets(wallets.filter((w) => w._id !== walletId));
        toast("Wallet deleted", "success");
      } else {
        toast("Failed to delete wallet", "error");
      }
    } catch {
      toast("Error deleting wallet", "error");
    }
  };

  const handleLeaveConfirmed = async () => {
    const { walletId, walletName } = confirmLeave;
    setConfirmLeave({ open: false, walletId: "", walletName: "" });
    try {
      const res = await fetch("/api/finance/wallets", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: walletId, leaveWallet: true }),
      });

      if (res.ok) {
        syncWallets(wallets.filter((w) => w._id !== walletId));
        toast(`You left "${walletName}"`, "info");
      } else {
        toast("Failed to leave wallet", "error");
      }
    } catch {
      toast("Error leaving wallet", "error");
    }
  };

  const openWalletMenu = (id: string, rect: DOMRect) => {
    if (activeMenuWalletId === id) {
      setActiveMenuWalletId(null);
      setMenuPosition(null);
    } else {
      const dropdownHeight = 220;
      const openUpward = rect.bottom + dropdownHeight > window.innerHeight;
      setMenuPosition({
        top: openUpward
          ? Math.max(10, rect.top - dropdownHeight - 4)
          : rect.bottom + 4,
        right: Math.max(16, window.innerWidth - rect.right),
      });
      setActiveMenuWalletId(id);
    }
  };

  if (loading && wallets.length === 0) {
    return (
      <PageLoading
        title="Loading Wallets..."
        subtitle="Fetching your financial accounts"
      />
    );
  }

  return (
    <div className="min-h-screen text-white px-4 pt-3 pb-nav-safe max-w-lg mx-auto">
      {/* ── Top Bar ──────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between py-2 border-b border-white/6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (typeof window !== "undefined" && window.history.length > 1) {
                router.back();
              } else {
                router.push("/");
              }
            }}
            className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer"
            aria-label="Go back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-white text-lg font-bold leading-tight">{tr("My Wallets", "Dompet Saya")}</h1>
            <p className="text-slate-400 text-[11px]">
              {activeWallets.length} {activeWallets.length === 1 ? tr("wallet", "dompet") : tr("wallets", "dompet")} {tr("active", "aktif")}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsAddModalOpen(true)}
          className="px-3.5 py-2 rounded-full text-xs font-bold text-white flex items-center gap-1.5 transition-all hover:brightness-110 active:scale-95 cursor-pointer"
          style={{
            backgroundColor: "var(--color-primary)",
            boxShadow: "0 4px 14px var(--color-primary-glow)",
          }}
        >
          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
          <span>{tr("Add Wallet", "Tambah Dompet")}</span>
        </button>
      </div>

      {/* ── Tabs: ACTIVE | ARCHIVED ──────────────────────────────────────── */}
      <div className="flex border-b border-white/8 text-xs font-bold tracking-wider mt-1">
        <button
          type="button"
          onClick={() => setActiveTab("ACTIVE")}
          className={`flex-1 py-3 text-center transition-colors relative cursor-pointer ${
            activeTab === "ACTIVE" ? "text-white" : "text-slate-500 hover:text-slate-300"
          }`}
        >
          {tr("ACTIVE", "AKTIF")} ({activeWallets.length})
          {activeTab === "ACTIVE" && (
            <div className="absolute bottom-0 left-6 right-6 h-0.5 bg-white rounded-full" />
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("ARCHIVED")}
          className={`flex-1 py-3 text-center transition-colors relative cursor-pointer ${
            activeTab === "ARCHIVED" ? "text-white" : "text-slate-500 hover:text-slate-300"
          }`}
        >
          {tr("ARCHIVED", "DIARSIPKAN")} ({archivedWallets.length})
          {activeTab === "ARCHIVED" && (
            <div className="absolute bottom-0 left-6 right-6 h-0.5 bg-white rounded-full" />
          )}
        </button>
      </div>

      {/* ── Wallet List or Empty State ───────────────────────────────────── */}
      <div className="mt-4 pb-24">
        {displayedWallets.length === 0 ? (
          <div className="py-16 flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 mb-4 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-slate-400">
              <WalletIcon className="w-8 h-8" />
            </div>
            <h3 className="text-white font-bold text-base mb-1">
              {activeTab === "ACTIVE" ? tr("No wallets yet", "Belum ada dompet") : tr("No archived wallets", "Tidak ada dompet yang diarsipkan")}
            </h3>
            <p className="text-slate-400 text-xs mb-5 max-w-xs">
              {activeTab === "ACTIVE"
                ? tr("Add your Cash or Bank wallet to start tracking your daily expenses.", "Tambahkan dompet Tunai atau Bank Anda untuk mulai mencatat pengeluaran harian.")
                : tr("Wallets you archive will appear here.", "Dompet yang Anda arsipkan akan muncul di sini.")}
            </p>
            {activeTab === "ACTIVE" && (
              <button
                type="button"
                onClick={() => setIsAddModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full text-white font-bold text-xs transition-all hover:brightness-110 cursor-pointer"
                style={{
                  backgroundColor: "var(--color-primary)",
                  boxShadow: "0 6px 18px var(--color-primary-glow)",
                }}
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                {tr("Create Wallet", "Buat Dompet")}
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {activeTab === "ACTIVE" && draggableWallets.length > 1 && (
              <div className="flex items-center justify-between text-[11px] text-slate-500 px-1 font-medium select-none">
                <span className="flex items-center gap-1.5">
                  <GripVertical className="w-3.5 h-3.5 text-slate-400" />
                  {tr("Drag handle to reorder", "Seret gagang untuk mengurutkan")}
                </span>
                <span>{displayedWallets.length} {tr("wallets", "dompet")}</span>
              </div>
            )}

            {/* Pinned Default Wallet(s) — cannot be dragged, always at the top */}
            {defaultWallets.map((wallet) => (
              <div
                key={wallet._id}
                className="relative flex items-center justify-between p-4 rounded-2xl bg-[#16171b] border border-white/6 hover:border-white/15 transition-colors select-none"
              >
                <WalletRowBody
                  wallet={wallet}
                  currentUserEmail={currentUserEmail}
                  onSelectWallet={(id) => router.push(`/wallets/${id}`)}
                  onOpenMenu={openWalletMenu}
                />
              </div>
            ))}

            {/* Reorderable Non-Default Wallets */}
            {draggableWallets.length > 0 && (
              <Reorder.Group
                axis="y"
                values={draggableWallets}
                onReorder={handleReorder}
                className="space-y-2.5"
              >
                {draggableWallets.map((wallet) => (
                  <DraggableWalletRow
                    key={wallet._id}
                    wallet={wallet}
                    currentUserEmail={currentUserEmail}
                    canDrag={activeTab === "ACTIVE" && draggableWallets.length > 1}
                    onSelectWallet={(id) => router.push(`/wallets/${id}`)}
                    onOpenMenu={openWalletMenu}
                  />
                ))}
              </Reorder.Group>
            )}
          </div>
        )}
      </div>

      {/* ── Floating 3-Dot Options Menu ──────────────────────────────────── */}
      {typeof document !== "undefined" &&
        activeMenuWalletId &&
        menuPosition &&
        (() => {
          const targetWallet = sortedWallets.find((w) => w._id === activeMenuWalletId);
          if (!targetWallet) return null;

          const isTargetWalletOwner = Boolean(
            (!targetWallet.ownerEmail && !targetWallet.userId) ||
              (currentUserId &&
                targetWallet.userId &&
                String(targetWallet.userId) === String(currentUserId)) ||
              (currentUserEmail &&
                targetWallet.ownerEmail &&
                targetWallet.ownerEmail.toLowerCase() === currentUserEmail.toLowerCase())
          );

          return createPortal(
            <>
              <div
                className="fixed inset-0 z-[98] bg-transparent cursor-default"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveMenuWalletId(null);
                  setMenuPosition(null);
                }}
              />
              <div
                style={{
                  position: "fixed",
                  top: menuPosition.top,
                  right: menuPosition.right,
                }}
                className="z-[99] w-52 glass-popup bg-[#22242c] border border-white/10 rounded-2xl shadow-2xl py-1.5 animate-fade-in divide-y divide-white/6 text-xs font-semibold"
              >
                <div className="py-1">
                  {!targetWallet.isDefault && !targetWallet.archived && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveMenuWalletId(null);
                        setMenuPosition(null);
                        handleSetDefault(targetWallet._id);
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-slate-200 hover:bg-white/5 hover:text-white transition-colors text-left cursor-pointer"
                    >
                      <Star className="w-3.5 h-3.5 text-amber-400" />
                      <span>{tr("Set as default wallet", "Jadikan dompet utama")}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setActiveMenuWalletId(null);
                      setMenuPosition(null);
                      router.push(`/transactions/transfer?fromWalletId=${targetWallet._id}`);
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-slate-200 hover:bg-white/5 hover:text-white transition-colors text-left cursor-pointer"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5 text-sky-400" />
                    <span>{tr("Transfer money", "Transfer uang")}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveMenuWalletId(null);
                      setMenuPosition(null);
                      router.push(`/transactions/adjust-balance?walletId=${targetWallet._id}`);
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-slate-200 hover:bg-white/5 hover:text-white transition-colors text-left cursor-pointer"
                  >
                    <Sliders className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{tr("Adjust balance", "Sesuaikan saldo")}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveMenuWalletId(null);
                      setMenuPosition(null);
                      router.push(`/wallets/${targetWallet._id}`);
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-slate-200 hover:bg-white/5 hover:text-white transition-colors text-left cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-[var(--color-primary-light)]" />
                    <span>{tr("Edit", "Ubah")}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveMenuWalletId(null);
                      setMenuPosition(null);
                      handleToggleArchive(targetWallet);
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-slate-200 hover:bg-white/5 hover:text-white transition-colors text-left cursor-pointer"
                  >
                    <Archive className="w-3.5 h-3.5 text-slate-400" />
                    <span>{targetWallet.archived ? tr("Unarchive", "Pulihkan") : tr("Archive", "Arsipkan")}</span>
                  </button>
                </div>

                <div className="py-1">
                  {isTargetWalletOwner ? (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveMenuWalletId(null);
                        setMenuPosition(null);
                        setConfirmDelete({
                          open: true,
                          walletId: targetWallet._id,
                          walletName: targetWallet.name,
                        });
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-red-400 hover:bg-red-500/10 transition-colors text-left cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete wallet</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveMenuWalletId(null);
                        setMenuPosition(null);
                        setConfirmLeave({
                          open: true,
                          walletId: targetWallet._id,
                          walletName: targetWallet.name,
                        });
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-red-400 hover:bg-red-500/10 transition-colors text-left cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Leave wallet</span>
                    </button>
                  )}
                </div>
              </div>
            </>,
            document.body
          );
        })()}

      {/* ── Create Wallet Modal ──────────────────────────────────────────── */}
      <AnimatePresence>
        {isAddModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pb-24 sm:pb-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAddModalOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative z-10 w-full max-w-md bg-[#131418] border border-white/10 rounded-3xl p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-white/8">
                <div>
                  <h3 className="text-white font-bold text-lg">New Wallet</h3>
                  <p className="text-slate-400 text-xs">Add a financial account to track</p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3">
                <input
                  type="text"
                  placeholder="Wallet Name (e.g. Cash, Bank BCA)"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-[#16171b] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[var(--color-primary)] transition-colors"
                />

                {(() => {
                  const selectedTypeOption =
                    WALLET_TYPE_OPTIONS.find((opt) => opt.value === type) || WALLET_TYPE_OPTIONS[0];
                  const selectedCurrencyInfo =
                    CURRENCY_INFO[currency as SupportedCurrency] || {
                      name: currency,
                      symbol: currency,
                      flag: "💳",
                      displayCode: currency,
                    };

                  return (
                    <div className="flex gap-2">
                      {/* Wallet Type Dropdown */}
                      <div
                        className={`relative flex-1 ${isCreateTypeDropdownOpen ? "z-30" : "z-10"}`}
                        ref={createTypeDropdownRef}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setIsCreateTypeDropdownOpen((v) => !v);
                            setIsCreateCurrencyDropdownOpen(false);
                            setIsKeypadOpen(false);
                          }}
                          className="w-full flex items-center justify-between bg-[#16171b] border border-white/10 hover:border-white/20 rounded-xl px-3 py-2.5 text-xs text-white outline-none focus:border-[var(--color-primary)] transition-all cursor-pointer"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <WalletTypeIcon type={selectedTypeOption.value} size="xs" />
                            <span className="font-semibold text-xs truncate text-white">
                              {selectedTypeOption.label}
                            </span>
                          </div>
                          <ChevronDown
                            className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 flex-shrink-0 ml-1 ${
                              isCreateTypeDropdownOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>

                        {isCreateTypeDropdownOpen && (
                          <div className="absolute left-0 top-[calc(100%+6px)] z-[85] w-72 max-h-60 glass-popup bg-[#1a1c23] border border-white/10 rounded-2xl shadow-2xl overflow-y-auto animate-fade-in py-1 divide-y divide-white/6 text-left">
                            {WALLET_TYPE_OPTIONS.map((opt) => {
                              const isSelected = type === opt.value;
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setType(opt.value);
                                    setIsCreateTypeDropdownOpen(false);
                                  }}
                                  className={`w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                                    isSelected
                                      ? "bg-[var(--color-primary-subtle)] text-[var(--color-primary-light)]"
                                      : "text-slate-300 hover:bg-white/5"
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <WalletTypeIcon type={opt.value} size="sm" />
                                    <div className="truncate text-left">
                                      <span className="font-bold text-white">{opt.label}</span>
                                      <p className="text-[10px] text-slate-400 font-normal truncate">
                                        {opt.description}
                                      </p>
                                    </div>
                                  </div>
                                  {isSelected && (
                                    <Check className="w-4 h-4 text-[var(--color-primary-light)] flex-shrink-0 ml-2" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Currency Dropdown */}
                      <div
                        className={`relative ${isCreateCurrencyDropdownOpen ? "z-30" : "z-10"}`}
                        ref={createCurrencyDropdownRef}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setIsCreateCurrencyDropdownOpen((v) => !v);
                            setIsCreateTypeDropdownOpen(false);
                          }}
                          className="h-full flex items-center justify-between bg-[#16171b] border border-white/10 hover:border-white/20 rounded-xl px-3 py-2.5 text-xs font-bold text-white outline-none focus:border-[var(--color-primary)] transition-all cursor-pointer gap-2"
                        >
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <CurrencyFlag
                              flag={selectedCurrencyInfo.flag}
                              code={currency}
                              className="text-base flex-shrink-0"
                            />
                            <span>{getCurrencyDisplayCode(currency)}</span>
                          </div>
                          <ChevronDown
                            className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 flex-shrink-0 ${
                              isCreateCurrencyDropdownOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>

                        {isCreateCurrencyDropdownOpen && (
                          <div className="absolute right-0 top-[calc(100%+6px)] z-[85] w-64 max-h-60 glass-popup bg-[#1a1c23] border border-white/10 rounded-2xl shadow-2xl overflow-y-auto animate-fade-in py-1 divide-y divide-white/6 text-left">
                            {SUPPORTED_CURRENCIES.map((code) => {
                              const info = CURRENCY_INFO[code as SupportedCurrency];
                              const isSelected = currency === code;
                              return (
                                <button
                                  key={code}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setCurrency(code);
                                    setIsCreateCurrencyDropdownOpen(false);
                                  }}
                                  className={`w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                                    isSelected
                                      ? "bg-[var(--color-primary-subtle)] text-[var(--color-primary-light)]"
                                      : "text-slate-300 hover:bg-white/5"
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <CurrencyFlag
                                      flag={info?.flag ?? ""}
                                      code={code}
                                      className="text-base flex-shrink-0"
                                    />
                                    <div className="truncate text-left">
                                      <div className="flex items-center gap-1.5">
                                        <span className="font-bold text-white">
                                          {info?.displayCode ?? code}
                                        </span>
                                        <span className="text-[11px] text-slate-400">
                                          ({info?.symbol})
                                        </span>
                                      </div>
                                      <p className="text-[10px] text-slate-400 font-normal truncate">
                                        {info?.name}
                                      </p>
                                    </div>
                                  </div>
                                  {isSelected && (
                                    <Check className="w-4 h-4 text-[var(--color-primary-light)] flex-shrink-0 ml-2" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Initial Balance with Custom Keypad Trigger */}
                <div className="p-3.5 bg-[#16171b] border border-white/10 rounded-xl">
                  <p className="text-slate-400 text-[11px] font-medium mb-1">Initial balance</p>
                  <div
                    className={`py-1.5 flex items-center gap-2.5 cursor-text border-b-2 transition-colors duration-200 ${
                      isKeypadOpen
                        ? "border-[var(--color-primary-light)]"
                        : "border-[var(--color-primary)]/40"
                    }`}
                    onClick={() => {
                      setIsCreateTypeDropdownOpen(false);
                      setIsCreateCurrencyDropdownOpen(false);
                      setIsKeypadOpen(true);
                    }}
                  >
                    <span className="text-slate-400 font-semibold text-xs bg-white/6 px-2 py-0.5 rounded-md flex-shrink-0">
                      {getCurrencyDisplayCode(currency)}
                    </span>
                    <span className="text-xl font-extrabold tracking-tight text-white">
                      {formatKeypadDisplay(balance)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-semibold text-xs transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleCreate}
                  disabled={saving || !name.trim()}
                  className="flex-1 py-2.5 rounded-xl text-white font-bold text-xs transition-all hover:brightness-110 disabled:opacity-50 cursor-pointer"
                  style={{
                    backgroundColor: "var(--color-primary)",
                    boxShadow: "0 4px 14px var(--color-primary-glow)",
                  }}
                >
                  {saving ? "Creating..." : "Create Wallet"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── Confirm Delete Dialog ────────────────────────────────────────── */}
      <AnimatePresence>
        {confirmDelete.open && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center p-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setConfirmDelete({ open: false, walletId: "", walletName: "" })}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 350 }}
              className="relative z-10 w-full max-w-xs bg-[#1a1c23] border border-white/10 rounded-3xl p-6 shadow-2xl text-center"
            >
              <div className="w-12 h-12 mx-auto mb-4 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center">
                <AlertTriangle className="w-6 h-6 text-red-400" />
              </div>
              <h4 className="text-white font-bold text-base mb-1">Delete wallet?</h4>
              <p className="text-slate-400 text-sm mb-5">
                <span className="text-white font-semibold">{confirmDelete.walletName}</span> will be
                permanently removed. This cannot be undone.
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmDelete({ open: false, walletId: "", walletName: "" })}
                  className="flex-1 py-2.5 rounded-2xl bg-white/5 hover:bg-white/10 text-slate-300 font-semibold text-sm transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDeleteConfirmed}
                  className="flex-1 py-2.5 rounded-2xl bg-red-500 hover:bg-red-400 text-white font-bold text-sm transition-colors cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── Confirm Leave Dialog ─────────────────────────────────────────── */}
      <AnimatePresence>
        {confirmLeave.open && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center p-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setConfirmLeave({ open: false, walletId: "", walletName: "" })}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 350 }}
              className="relative z-10 w-full max-w-xs bg-[#1a1c23] border border-white/10 rounded-3xl p-6 shadow-2xl text-center"
            >
              <div className="w-12 h-12 mx-auto mb-4 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center">
                <LogOut className="w-6 h-6 text-red-400" />
              </div>
              <h4 className="text-white font-bold text-base mb-1">Leave wallet?</h4>
              <p className="text-slate-400 text-sm mb-5">
                Are you sure you want to leave{" "}
                <span className="text-white font-semibold">{confirmLeave.walletName}</span>? You will
                no longer have access to this wallet.
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmLeave({ open: false, walletId: "", walletName: "" })}
                  className="flex-1 py-2.5 rounded-2xl bg-white/5 hover:bg-white/10 text-slate-300 font-semibold text-sm transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleLeaveConfirmed}
                  className="flex-1 py-2.5 rounded-2xl bg-red-500 hover:bg-red-400 text-white font-bold text-sm transition-colors cursor-pointer"
                >
                  Leave
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── Custom Keypad Drawer for Initial Balance ─────────────────────── */}
      <AnimatePresence>
        {isKeypadOpen && (
          <>
            <motion.div
              key="create-wallet-keypad-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              onClick={() => setIsKeypadOpen(false)}
              className="fixed inset-0 z-[85] bg-black/50"
            />
            <motion.div
              key="create-wallet-keypad-panel"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 350 }}
              className="fixed bottom-0 left-0 right-0 z-[90] w-full max-w-lg mx-auto bg-[#18191f] border-t border-white/10 rounded-t-3xl shadow-2xl px-4 pt-3 pb-safe"
            >
              <div className="flex justify-center mb-3">
                <div className="w-10 h-1 rounded-full bg-white/20" />
              </div>
              <div className="flex items-center justify-between px-2 pb-3 border-b border-white/6 mb-2">
                <span className="text-slate-400 text-xs font-semibold uppercase tracking-wider">
                  Initial Balance
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-400 bg-white/6 px-2 py-0.5 rounded-lg">
                    {getCurrencyDisplayCode(currency)}
                  </span>
                  <span className="text-2xl font-extrabold text-[#29b6f6] tracking-tight">
                    {formatKeypadDisplay(balance)}
                  </span>
                </div>
              </div>
              <CustomKeypad
                value={balance}
                onChange={(val) => setBalance(val)}
                onSubmit={() => {
                  if (/[+\-×÷*/]/.test(balance)) {
                    setBalance(safeEvaluateMath(balance));
                  } else {
                    setIsKeypadOpen(false);
                  }
                }}
                showQuickChips={false}
              />
              <div className="flex items-center gap-3 px-2 pt-3 pb-5 border-t border-white/8 mt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (/[+\-×÷*/]/.test(balance)) {
                      setBalance(safeEvaluateMath(balance));
                    }
                    setIsKeypadOpen(false);
                  }}
                  className="flex-1 py-3 rounded-full bg-[var(--color-primary)] hover:brightness-110 active:brightness-95 text-white font-bold text-sm tracking-wide transition-all shadow-md active:scale-[0.99] text-center cursor-pointer"
                  style={{ boxShadow: "0 6px 16px var(--color-primary-glow)" }}
                >
                  Done
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
