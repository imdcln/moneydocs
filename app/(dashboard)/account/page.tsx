"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { signOut } from "next-auth/react";
import {
  HelpCircle,
  ChevronRight,
  Wallet as WalletIcon,
  Briefcase,
  Globe2,
  LogOut,
  Palette,
  Camera,
  CheckCircle2,
  AlertCircle,
  Calculator,
  ShieldCheck,
  FileSpreadsheet,
  Droplets,
  PiggyBank,
  Languages,
} from "lucide-react";
import GlobalCurrencyModal from "@/components/admin/GlobalCurrencyModal";
import ThemeColorModal from "@/components/ThemeColorModal";
import LanguageModal from "@/components/admin/LanguageModal";
import ProfileColorModal, { getProfilePresetByGradient } from "@/components/admin/ProfileColorModal";
import { CURRENCY_INFO, SupportedCurrency } from "@/lib/currency";
import { canAccessWrapped } from "@/lib/wrappedAccess";
import CurrencyFlag from "@/components/admin/CurrencyFlag";
import { useTheme } from "@/context/ThemeContext";
import { useLanguage } from "@/context/LanguageContext";
import { SUPPORTED_LANGUAGES, THEME_COLOR_ID } from "@/lib/i18n";
import { GoogleIcon } from "@/components/ui/AppIcons";
import PageLoading from "@/components/ui/PageLoading";
import { getCache, setCache, clearUserClientCache, CACHE_KEYS, CACHE_TTL } from "@/lib/clientCache";

interface Wallet {
  _id: string;
  name: string;
  type: string;
  balance: number;
  currency: string;
  isDefault?: boolean;
}

export default function AccountPage() {
  const [userName, setUserName] = useState("Declane");
  const [userEmail, setUserEmail] = useState("declane.docs@gmail.com");
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [baseCurrency, setBaseCurrency] = useState("IDR");
  const [profileColor, setProfileColor] = useState("from-pink-500 to-rose-400");
  const [userImage, setUserImage] = useState<string | null>(null);
  const [isVerified, setIsVerified] = useState(false);
  const [authProvider, setAuthProvider] = useState<"credentials" | "google">("credentials");
  const [wallets, setWallets] = useState<Wallet[]>(() => {
    if (typeof window !== "undefined") {
      const cached = getCache<Wallet[]>(CACHE_KEYS.WALLETS);
      if (cached && Array.isArray(cached) && cached.length > 0) return cached;
    }
    return [];
  });
  const [loading, setLoading] = useState(() => {
    if (typeof window !== "undefined") {
      const cached = getCache<Wallet[]>(CACHE_KEYS.WALLETS);
      if (cached && Array.isArray(cached) && cached.length > 0) return false;
    }
    return true;
  });
  const [isCurrencyModalOpen, setIsCurrencyModalOpen] = useState(false);
  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);
  const [isLanguageModalOpen, setIsLanguageModalOpen] = useState(false);
  const [isProfileColorModalOpen, setIsProfileColorModalOpen] = useState(false);
  const { currentColor, resetColor, isTranslucent } = useTheme();
  const { language, syncLanguageFromServer, t } = useLanguage();

  useEffect(() => {
    if (typeof window !== "undefined") {
      const cachedColor = localStorage.getItem("dclne_profile_color");
      if (cachedColor) setProfileColor(cachedColor);
      const cachedImage = localStorage.getItem("dclne_profile_image");
      if (cachedImage) setUserImage(cachedImage);
    }

    const handleColorChange = (e: CustomEvent<string>) => {
      if (e.detail) setProfileColor(e.detail);
    };
    const handleImageChange = (e: CustomEvent<string | null>) => {
      setUserImage(e.detail);
    };

    window.addEventListener("profile-color-changed", handleColorChange as EventListener);
    window.addEventListener("profile-image-changed", handleImageChange as EventListener);

    // Serve cached data instantly while fetching fresh data in background
    const cachedUser = getCache<Record<string, string>>(CACHE_KEYS.USER);
    const cachedWallets = getCache<Wallet[]>(CACHE_KEYS.WALLETS);

    const applyUserData = (user: Record<string, string>) => {
      setUserName(user.name || "Declane");
      setUserEmail(user.email || "declane.docs@gmail.com");
      setVerifiedEmail(user.email || null);
      setIsVerified(Boolean(user.isVerified));
      setAuthProvider((user.authProvider as "credentials" | "google") || "credentials");
      if (user.baseCurrency) setBaseCurrency(user.baseCurrency);
      if (user.language) syncLanguageFromServer(user.language);
      if (user.profileColor) {
        setProfileColor(user.profileColor);
        if (typeof window !== "undefined") {
          localStorage.setItem("dclne_profile_color", user.profileColor);
        }
      }
      setUserImage(user.image || null);
      if (typeof window !== "undefined") {
        if (user.image) {
          localStorage.setItem("dclne_profile_image", user.image);
        } else {
          localStorage.removeItem("dclne_profile_image");
        }
      }
    };

    if (cachedUser?.email && cachedWallets) {
      // Instant render from cache
      applyUserData(cachedUser);
      setWallets(cachedWallets);
      setLoading(false);
    }

    // Always fetch fresh data (cache will be updated for next visit)
    Promise.all([
      fetch("/api/finance/user", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
      fetch("/api/finance/wallets", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
    ]).then(([userData, walletData]) => {
      if (userData.user) {
        applyUserData(userData.user);
        setCache(CACHE_KEYS.USER, userData.user, CACHE_TTL.USER);
      }
      const freshWallets = walletData.wallets ?? [];
      setWallets(freshWallets);
      if (freshWallets.length > 0) {
        setCache(CACHE_KEYS.WALLETS, freshWallets, CACHE_TTL.WALLETS);
      }
      setLoading(false);
    });

    return () => {
      window.removeEventListener("profile-color-changed", handleColorChange as EventListener);
      window.removeEventListener("profile-image-changed", handleImageChange as EventListener);
    };
  }, [syncLanguageFromServer]);

  if (loading) {
    return (
      <PageLoading
        title={t.account.loadingTitle}
        subtitle={t.account.loadingSubtitle}
      />
    );
  }

  const firstInitial = (userName?.[0] || "D").toUpperCase();
  const profilePreset = getProfilePresetByGradient(profileColor);
  const currentLanguageMeta =
    SUPPORTED_LANGUAGES.find((l) => l.code === language) || SUPPORTED_LANGUAGES[0];
  const currencyMeta = CURRENCY_INFO[baseCurrency as SupportedCurrency] || {
    symbol: baseCurrency,
    flag: "🌐",
    name: baseCurrency,
  };
  const wrappedAccess = canAccessWrapped(verifiedEmail);
  const showWrappedEntry = wrappedAccess.allowed;
  const wrappedYear = wrappedAccess.wrappedYear;

  return (
    <div className="px-4 pt-3 pb-nav-safe max-w-lg mx-auto space-y-5">
      {/* ── Top Bar ──────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between py-1">
        <h1 className="text-white text-2xl font-bold tracking-tight">{t.account.title}</h1>
        <Link
          href="/account/help"
          className="flex items-center gap-1.5 text-slate-400 hover:text-white cursor-pointer transition-colors"
        >
          <span className="text-xs font-semibold">{t.account.support}</span>
          <HelpCircle className="w-4 h-4" />
        </Link>
      </div>

      {/* ── User Profile Card (Clickable to My Account page) ─────────────── */}
      <div className="block money-card p-6 bg-[#141519] border border-white/8 hover:border-white/15 rounded-3xl text-center relative overflow-hidden shadow-xl transition-all group">
        {/* Dynamic circular avatar with picture / letter and change profile trigger */}
        <div className="relative mx-auto w-20 h-20 mb-3 flex items-center justify-center">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsProfileColorModalOpen(true);
            }}
            className="relative cursor-pointer group/avatar focus:outline-none"
            title={t.account.avatarTitle}
          >
            <div
              className={`w-20 h-20 rounded-full bg-gradient-to-tr ${profileColor} flex items-center justify-center text-white text-3xl font-extrabold shadow-lg transition-transform group-hover/avatar:scale-105 overflow-hidden ${
                userImage ? "p-0.5" : ""
              }`}
              style={{
                boxShadow: `0 8px 22px -2px ${profilePreset.glow}`,
              }}
            >
              {userImage ? (
                <img
                  src={userImage}
                  alt={userName}
                  className="w-full h-full rounded-full object-cover"
                  referrerPolicy="no-referrer"
                  onError={() => setUserImage(null)}
                />
              ) : (
                <span>{firstInitial}</span>
              )}
            </div>
            <div
              className="absolute bottom-0 right-0 w-6 h-6 rounded-full bg-[#1b1d24] border border-white/20 flex items-center justify-center text-white shadow-md group-hover/avatar:border-white transition-all"
              style={{
                borderColor: profilePreset.accentColor ? `${profilePreset.accentColor}55` : undefined,
                boxShadow: `0 2px 8px ${profilePreset.glow}`,
              }}
            >
              {userImage ? (
                <Camera className="w-3 h-3 transition-colors duration-300" style={{ color: profilePreset.accentColor }} />
              ) : (
                <Palette className="w-3 h-3 transition-colors duration-300" style={{ color: profilePreset.accentColor }} />
              )}
            </div>
          </button>
        </div>

        {/* User Name & Email */}
        <Link href="/account/my-account" className="block cursor-pointer">
          <h2 className="text-white font-extrabold text-lg tracking-tight hover:text-[var(--color-primary-light)] transition-colors">
            {userName}
          </h2>
          <p className="text-slate-400 text-xs mt-0.5">{userEmail}</p>

          {/* Account Status Badge: Google Icon or Verified / Unverified */}
          <div className="mt-2 flex items-center justify-center">
            {authProvider === "google" ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-slate-200 text-[11px] font-medium shadow-sm">
                <GoogleIcon className="w-3.5 h-3.5 flex-shrink-0" />
              </span>
            ) : isVerified ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-[11px] font-medium shadow-sm">
                <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0 text-emerald-400" />
                <span>{t.account.verified}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-400 text-[11px] font-medium shadow-sm">
                <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 text-amber-400" />
                <span>{t.account.unverified}</span>
              </span>
            )}
          </div>

          <div className="mt-3.5 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/5 text-[11px] font-semibold text-slate-300 hover:bg-white/10 transition-colors">
            <span>{t.account.manageAccount}</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
          </div>
        </Link>
      </div>

      {/* ── Published Seasonal Entry: Money Docs Wrapped ─────────────────── */}
      {showWrappedEntry && (
        <Link
          href="/wrapped"
          className="group relative flex items-center justify-between gap-3.5 p-4 rounded-3xl border overflow-hidden transition-all duration-200 hover:scale-[1.01] active:scale-[0.99] shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary-light)]"
          style={{
            background:
              "linear-gradient(135deg, color-mix(in oklab, var(--color-primary) 20%, #141519) 0%, #141519 52%, rgba(6, 182, 212, 0.16) 100%)",
            borderColor: "var(--color-primary-border)",
          }}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src="/assets/icons/MoneyDocs_Logomark_Square.png"
              alt="Money Docs"
              className="w-10 h-10 rounded-xl object-cover flex-shrink-0 border border-white/15 shadow-md"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-white font-bold text-sm tracking-tight">
                  Money Docs Wrapped
                </p>
                <span
                  className="inline-flex items-center text-[9px] font-extrabold px-1.5 py-0.5 rounded-full uppercase tracking-widest border"
                  style={{
                    backgroundColor: "var(--color-primary-subtle)",
                    color: "var(--color-primary-light)",
                    borderColor: "var(--color-primary-border)",
                  }}
                >
                  {wrappedYear}
                </span>
              </div>
              <p className="text-slate-300/80 text-xs mt-0.5 truncate">
                {language === "id"
                  ? "Kilas balik keuangan tahunanmu"
                  : "Your story-style year in review"}
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-300 flex-shrink-0 group-hover:translate-x-0.5 transition-transform" />
        </Link>
      )}

      {/* â”€â”€ Menu List Items â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <div className="money-card bg-[#141519] border border-white/8 rounded-3xl divide-y divide-white/5 overflow-hidden shadow-lg">
        {/* Primary Theme Color Menu */}
        <button
          onClick={() => setIsThemeModalOpen(true)}
          className="w-full flex items-center justify-between p-4 hover:bg-white/3 transition-colors text-left cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center transition-colors shadow-sm"
              style={{
                backgroundColor: currentColor.subtle,
                color: currentColor.primaryLight,
                border: `1px solid ${currentColor.border}`,
              }}
            >
              <Palette className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <p className="text-white font-semibold text-sm">{t.account.themeColor}</p>
                <span
                  className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider"
                  style={{
                    backgroundColor: currentColor.subtle,
                    color: currentColor.primaryLight,
                    border: `1px solid ${currentColor.border}`,
                  }}
                >
                  {isTranslucent && <Droplets className="w-2.5 h-2.5" />}
                  {currentColor.id}
                </span>
              </div>
              <p className="text-slate-400 text-xs mt-0.5 flex items-center gap-1.5">
                <span
                  className="w-2 h-2 rounded-full inline-block"
                  style={{ backgroundColor: currentColor.primary }}
                />
                <span>{language === "id" && THEME_COLOR_ID[currentColor.id] ? THEME_COLOR_ID[currentColor.id].description : currentColor.description}</span>
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-500" />
        </button>

        {/* Login & Security */}
        <Link
          href="/account/my-account#security"
          className="flex items-center justify-between p-4 hover:bg-white/3 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-slate-800 flex items-center justify-center text-slate-300">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-white font-semibold text-sm">{t.account.loginSecurity}</p>
              <p className="text-slate-400 text-xs">{t.account.loginSecurityDesc}</p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-500" />
        </Link>

        {/* My Wallets */}
        <Link
          href="/wallets"
          className="flex items-center justify-between p-4 hover:bg-white/3 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-slate-800 flex items-center justify-center text-slate-300">
              <WalletIcon className="w-5 h-5" />
            </div>
            <div>
              <p className="text-white font-semibold text-sm">{t.account.myWallets}</p>
              <p className="text-slate-400 text-xs">
                {wallets.length} {wallets.length === 1 ? t.account.walletSingular : t.account.walletPlural} {t.account.walletsConnected}
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-500" />
        </Link>

        {/* Savings Plan */}
        <Link
          href="/account/savings-plan"
          className="flex items-center justify-between p-4 hover:bg-white/3 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center transition-colors"
              style={{
                backgroundColor: currentColor.subtle,
                color: currentColor.primaryLight,
              }}
            >
              <PiggyBank className="w-5 h-5" />
            </div>
            <div>
              <p className="text-white font-semibold text-sm">{t.account.savingsPlan}</p>
              <p className="text-slate-400 text-xs">{t.account.savingsPlanDesc}</p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-500" />
        </Link>

        {/* Money Converter Calculator */}
        <Link
          href="/account/converter"
          className="flex items-center justify-between p-4 hover:bg-white/3 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center transition-colors"
              style={{
                backgroundColor: currentColor.subtle,
                color: currentColor.primaryLight,
              }}
            >
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <p className="text-white font-semibold text-sm">{t.account.moneyConverter}</p>
              <p className="text-slate-400 text-xs">{t.account.moneyConverterDesc}</p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-500" />
        </Link>

        {/* Export Transactions to Excel */}
        <Link
          href="/transactions/export"
          className="flex items-center justify-between p-4 hover:bg-white/3 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center transition-colors"
              style={{
                backgroundColor: currentColor.subtle,
                color: currentColor.primaryLight,
              }}
            >
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <p className="text-white font-semibold text-sm">{t.account.exportTransactions}</p>
              <p className="text-slate-400 text-xs">{t.account.exportTransactionsDesc}</p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-500" />
        </Link>

        {/* Events & Travels */}
        <Link
          href="/events"
          className="flex items-center justify-between p-4 hover:bg-white/3 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-slate-800 flex items-center justify-center text-slate-300">
              <Briefcase className="w-5 h-5" />
            </div>
            <span className="text-white font-semibold text-sm">{t.account.eventsTravels}</span>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-500" />
        </Link>

        {/* Global Currency Selector */}
        <button
          onClick={() => setIsCurrencyModalOpen(true)}
          className="w-full flex items-center justify-between p-4 hover:bg-white/3 transition-colors text-left cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-slate-800 flex items-center justify-center text-slate-300">
              <Globe2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-white font-semibold text-sm">{t.account.globalCurrency}</p>
              <p className="text-slate-400 text-xs flex items-center gap-1.5 mt-0.5">
                <CurrencyFlag flag={currencyMeta.flag} code={baseCurrency} className="text-sm" />
                <span>{baseCurrency} ({currencyMeta.symbol})</span>
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-500" />
        </button>

        {/* Language Settings */}
        <button
          onClick={() => setIsLanguageModalOpen(true)}
          className="w-full flex items-center justify-between p-4 hover:bg-white/3 transition-colors text-left cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-slate-800 flex items-center justify-center text-slate-300">
              <Languages className="w-5 h-5" />
            </div>
            <div>
              <p className="text-white font-semibold text-sm">{t.account.languageSettings}</p>
              <p className="text-slate-400 text-xs flex items-center gap-1.5 mt-0.5">
                <CurrencyFlag flag={currentLanguageMeta.flag} code={currentLanguageMeta.code} className="text-sm" />
                <span>{currentLanguageMeta.nativeName}</span>
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-500" />
        </button>

        {/* Support */}
        <Link
          href="/account/help"
          className="flex items-center justify-between p-4 hover:bg-white/3 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-slate-800 flex items-center justify-center text-slate-300">
              <HelpCircle className="w-5 h-5" />
            </div>
            <span className="text-white font-semibold text-sm">{t.account.support}</span>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-500" />
        </Link>

        {/* Sign Out */}
        <button
          onClick={() => { clearUserClientCache(); resetColor(); signOut({ callbackUrl: "/auth/signin" }); }}
          className="w-full flex items-center justify-between p-4 hover:bg-red-500/5 transition-colors text-left cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-red-500/10 flex items-center justify-center text-red-400">
              <LogOut className="w-5 h-5" />
            </div>
            <span className="text-red-400 font-semibold text-sm">{t.account.signOut}</span>
          </div>
          <ChevronRight className="w-5 h-5 text-red-400/50" />
        </button>
      </div>

      {/* Global Currency Modal */}
      <GlobalCurrencyModal
        isOpen={isCurrencyModalOpen}
        onClose={() => setIsCurrencyModalOpen(false)}
        currentCurrency={baseCurrency}
        onCurrencyChanged={(c) => setBaseCurrency(c)}
      />

      {/* Language Settings Modal */}
      <LanguageModal
        isOpen={isLanguageModalOpen}
        onClose={() => setIsLanguageModalOpen(false)}
      />

      {/* Theme Color Settings Modal */}
      <ThemeColorModal
        isOpen={isThemeModalOpen}
        onClose={() => setIsThemeModalOpen(false)}
      />

      {/* Profile Avatar & Color Settings Modal */}
      <ProfileColorModal
        isOpen={isProfileColorModalOpen}
        onClose={() => setIsProfileColorModalOpen(false)}
        currentColor={profileColor}
        currentImage={userImage}
        userName={userName}
        onColorChange={(newColor) => setProfileColor(newColor)}
        onImageChange={(newImage) => setUserImage(newImage)}
      />
    </div>
  );
}
