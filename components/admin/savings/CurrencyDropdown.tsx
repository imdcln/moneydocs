"use client";

import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Check } from "lucide-react";
import {
  CURRENCY_INFO,
  SUPPORTED_CURRENCIES,
  getCurrencyDisplayCode,
  type SupportedCurrency,
} from "@/lib/currency";
import CurrencyFlag from "@/components/admin/CurrencyFlag";

interface CurrencyDropdownProps {
  value: string;
  onChange: (code: string) => void;
  className?: string;
}

export default function CurrencyDropdown({
  value,
  onChange,
  className = "",
}: CurrencyDropdownProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; right: number }>({ top: 0, right: 16 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const updatePosition = () => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    setCoords({
      top: rect.bottom + 6,
      right: Math.max(12, window.innerWidth - rect.right),
    });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        buttonRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleScrollOrResize = () => updatePosition();

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("resize", handleScrollOrResize);
    window.addEventListener("scroll", handleScrollOrResize, true);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("resize", handleScrollOrResize);
      window.removeEventListener("scroll", handleScrollOrResize, true);
    };
  }, [open]);

  const normCode = (value === "NTD" ? "TWD" : value || "TWD") as SupportedCurrency;
  const currentInfo = CURRENCY_INFO[normCode];
  const displayCode = getCurrencyDisplayCode(normCode);

  const menu =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={menuRef}
            style={{ top: `${coords.top}px`, right: `${coords.right}px` }}
            className="fixed z-[85] w-60 max-h-64 bg-[#1a1c23] border border-white/10 rounded-2xl shadow-2xl overflow-y-auto py-1 divide-y divide-white/6 text-left"
          >
            {SUPPORTED_CURRENCIES.map((code) => {
              const info = CURRENCY_INFO[code];
              const isSelected = normCode === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => {
                    onChange(code);
                    setOpen(false);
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
                  {isSelected && (
                    <Check className="w-4 h-4 text-[var(--color-primary-light)] flex-shrink-0 ml-2" />
                  )}
                </button>
              );
            })}
          </div>,
          document.body
        )
      : null;

  return (
    <div className={`relative ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full h-10 flex items-center justify-between gap-1.5 px-3 rounded-xl bg-white/5 hover:bg-white/8 border border-white/10 text-white text-xs font-bold transition-colors cursor-pointer"
      >
        <span className="flex items-center gap-1.5 truncate">
          <CurrencyFlag
            flag={currentInfo?.flag || "🌐"}
            code={normCode}
            className="text-sm flex-shrink-0"
          />
          <span>{displayCode}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>
      {menu}
    </div>
  );
}
