"use client";

import { getWalletTypeConfig } from "@/lib/walletTypes";

type WalletIconSize = "xs" | "sm" | "md" | "lg" | "xl";

interface WalletTypeIconProps {
  type?: string | null;
  size?: WalletIconSize;
  className?: string;
}

const SIZE_CLASSES: Record<WalletIconSize, string> = {
  xs: "w-5 h-5 rounded-md",
  sm: "w-7 h-7 rounded-lg",
  md: "w-9 h-9 rounded-xl",
  lg: "w-10 h-10 rounded-2xl",
  xl: "w-11 h-11 rounded-2xl",
};

function CashWalletSvg() {
  return (
    <svg viewBox="0 0 54 54" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
      <rect width="54" height="54" rx="16" fill="#1b2533" />
      {/* Wallet Body */}
      <rect x="10" y="14" width="34" height="26" rx="6" fill="#ea580c" />
      {/* Wallet Top Fold Highlight */}
      <path
        d="M10 20C10 16.6863 12.6863 14 16 14H38C41.3137 14 44 16.6863 44 20V22H10V20Z"
        fill="#f97316"
      />
      {/* Card Peek */}
      <rect x="14" y="11" width="18" height="6" rx="2" fill="#fed7aa" opacity="0.9" />
      {/* Wallet Flap */}
      <path
        d="M32 23H44V31H32C29.7909 31 28 29.2091 28 27C28 24.7909 29.7909 23 32 23Z"
        fill="#c2410c"
      />
      {/* Clasp button */}
      <circle cx="33" cy="27" r="2.5" fill="#fef08a" />
      <circle cx="33" cy="27" r="1.2" fill="#ca8a04" />
    </svg>
  );
}

function BankWalletSvg() {
  return (
    <svg viewBox="0 0 54 54" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
      <rect width="54" height="54" rx="16" fill="#1b2533" />
      {/* Recessed Building Interior */}
      <rect x="14" y="21" width="26" height="16" fill="#1d4ed8" />
      {/* Roof Pediment */}
      <path d="M27 10L44 20H10L27 10Z" fill="#3b82f6" />
      <path d="M27 12.5L39.5 19.5H14.5L27 12.5Z" fill="#60a5fa" />
      {/* Roof Trim */}
      <rect x="11" y="20" width="32" height="3" rx="1.2" fill="#93c5fd" />
      {/* Columns */}
      <rect x="15.5" y="23" width="4" height="13" rx="1" fill="#dbeafe" />
      <rect x="25" y="23" width="4" height="13" rx="1" fill="#dbeafe" />
      <rect x="34.5" y="23" width="4" height="13" rx="1" fill="#dbeafe" />
      {/* Base Steps */}
      <rect x="12" y="36" width="30" height="3" rx="1.2" fill="#60a5fa" />
      <rect x="10" y="39" width="34" height="3.5" rx="1.5" fill="#2563eb" />
      {/* Pediment Emblem */}
      <circle cx="27" cy="16.5" r="2" fill="#fef08a" />
    </svg>
  );
}

function EWalletSvg() {
  return (
    <svg viewBox="0 0 54 54" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
      <rect width="54" height="54" rx="16" fill="#1b2533" />
      {/* Phone Body */}
      <rect x="15" y="9" width="24" height="36" rx="5" fill="#7c3aed" />
      {/* Phone Screen */}
      <rect x="17.5" y="13" width="19" height="26" rx="2.5" fill="#2e1065" />
      {/* Digital Card inside screen */}
      <rect x="19.5" y="16" width="15" height="10" rx="2" fill="#a855f7" />
      <rect x="19.5" y="16" width="15" height="3.5" rx="1.5" fill="#c084fc" />
      {/* Card Chip / Spark */}
      <rect x="21.5" y="21.5" width="4" height="2.8" rx="0.8" fill="#fef08a" />
      {/* Contactless / Balance bars */}
      <rect x="20" y="29" width="14" height="2.2" rx="1.1" fill="#ddd6fe" opacity="0.85" />
      <rect x="20" y="33" width="9" height="2.2" rx="1.1" fill="#a78bfa" opacity="0.7" />
      {/* Speaker & Home Indicator */}
      <rect x="23" y="10.6" width="8" height="1.4" rx="0.7" fill="#c4b5fd" />
      <circle cx="27" cy="41.8" r="1.5" fill="#ddd6fe" />
    </svg>
  );
}

function InvestmentWalletSvg() {
  return (
    <svg viewBox="0 0 54 54" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
      <rect width="54" height="54" rx="16" fill="#1b2533" />
      {/* Base Platform */}
      <rect x="10" y="40" width="34" height="3" rx="1.5" fill="#78350f" />
      {/* Ascending Chart Bars */}
      <rect x="12" y="30" width="7" height="10" rx="2" fill="#d97706" />
      <rect x="23.5" y="24" width="7" height="16" rx="2" fill="#f59e0b" />
      <rect x="35" y="17" width="7" height="23" rx="2" fill="#fbbf24" />
      {/* Trend Line */}
      <path
        d="M13 24L22 18L29 21L40 12"
        stroke="#fef08a"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Arrowhead */}
      <path
        d="M35.5 11.5H40.8V16.8"
        stroke="#fef08a"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Coin Accent */}
      <circle cx="15.5" cy="15" r="3" fill="#fbbf24" />
      <circle cx="15.5" cy="15" r="1.4" fill="#fef08a" />
    </svg>
  );
}

function OtherWalletSvg() {
  return (
    <svg viewBox="0 0 54 54" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
      <rect width="54" height="54" rx="16" fill="#1b2533" />
      {/* Back Card */}
      <rect
        x="15"
        y="12"
        width="28"
        height="18"
        rx="4"
        transform="rotate(6 15 12)"
        fill="#475569"
      />
      {/* Front Card */}
      <rect x="10" y="18" width="32" height="21" rx="5" fill="#0d9488" />
      {/* Card Top Strip */}
      <path
        d="M10 23C10 20.2386 12.2386 18 15 18H37C39.7614 18 42 20.2386 42 23V24.5H10V23Z"
        fill="#14b8a6"
      />
      {/* Card Chip */}
      <rect x="14.5" y="27" width="6" height="4.5" rx="1.2" fill="#fef08a" />
      {/* Card Lines */}
      <rect x="14.5" y="34" width="12" height="2" rx="1" fill="#99f6e4" opacity="0.8" />
      <circle cx="35.5" cy="33.5" r="2.5" fill="#5eead4" opacity="0.85" />
    </svg>
  );
}

export default function WalletTypeIcon({
  type,
  size = "md",
  className = "",
}: WalletTypeIconProps) {
  const conf = getWalletTypeConfig(type);
  const dims = SIZE_CLASSES[size];

  const renderSvg = () => {
    switch (conf.value) {
      case "CASH":
        return <CashWalletSvg />;
      case "BANK":
        return <BankWalletSvg />;
      case "E_WALLET":
        return <EWalletSvg />;
      case "INVESTMENT":
        return <InvestmentWalletSvg />;
      default:
        return <OtherWalletSvg />;
    }
  };

  return (
    <div
      className={`${dims} overflow-hidden shadow-md flex-shrink-0 ${className}`}
      title={conf.label}
    >
      {renderSvg()}
    </div>
  );
}
