import {
  Banknote,
  Landmark,
  Smartphone,
  TrendingUp,
  Layers,
  type LucideIcon,
} from "lucide-react";

export type WalletTypeKey = "CASH" | "BANK" | "E_WALLET" | "INVESTMENT" | "OTHER";

export interface WalletTypeOption {
  value: WalletTypeKey;
  label: string;
  description: string;
  icon: LucideIcon;
  hexColor: string;
  hexBg: string;
  color: string;
  bgColor: string;
  borderColor: string;
}

export const WALLET_TYPE_OPTIONS: WalletTypeOption[] = [
  {
    value: "CASH",
    label: "Cash",
    description: "Physical cash, paper bills & coins",
    icon: Banknote,
    hexColor: "#10b981",
    hexBg: "#093122",
    color: "text-emerald-400",
    bgColor: "bg-emerald-500/10",
    borderColor: "border-emerald-500/20",
  },
  {
    value: "BANK",
    label: "Bank Account",
    description: "Checking, savings & debit accounts",
    icon: Landmark,
    hexColor: "#3b82f6",
    hexBg: "#14254f",
    color: "text-blue-400",
    bgColor: "bg-blue-500/10",
    borderColor: "border-blue-500/20",
  },
  {
    value: "E_WALLET",
    label: "E-Wallet",
    description: "Digital wallet & mobile payment apps",
    icon: Smartphone,
    hexColor: "#a855f7",
    hexBg: "#291442",
    color: "text-purple-400",
    bgColor: "bg-purple-500/10",
    borderColor: "border-purple-500/20",
  },
  {
    value: "INVESTMENT",
    label: "Investment",
    description: "Stocks, crypto, mutual funds & bonds",
    icon: TrendingUp,
    hexColor: "#f59e0b",
    hexBg: "#382307",
    color: "text-amber-400",
    bgColor: "bg-amber-500/10",
    borderColor: "border-amber-500/20",
  },
  {
    value: "OTHER",
    label: "Other",
    description: "Gift cards, vouchers & other assets",
    icon: Layers,
    hexColor: "#94a3b8",
    hexBg: "#1f242d",
    color: "text-slate-400",
    bgColor: "bg-slate-500/10",
    borderColor: "border-slate-500/20",
  },
];

export const WALLET_TYPE_CONFIG: Record<string, WalletTypeOption> = Object.fromEntries(
  WALLET_TYPE_OPTIONS.map((opt) => [opt.value, opt])
);

export function getWalletTypeConfig(type?: string | null): WalletTypeOption {
  if (!type) return WALLET_TYPE_CONFIG.CASH;
  return WALLET_TYPE_CONFIG[type.toUpperCase()] || WALLET_TYPE_CONFIG.OTHER;
}
