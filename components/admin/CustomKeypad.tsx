"use client";

import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Delete, ChevronRight } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export type QuickOptionItem = string | { label: string; value: string };
export type QuickOptionsType = "none" | "amounts" | "budget" | "balance" | QuickOptionItem[];

const QUICK_OPTION_PRESETS: Record<"none" | "amounts" | "budget" | "balance", QuickOptionItem[]> = {
  none: [],
  amounts: ["100.0", "1000.0", "10000.0", "20000.0", "50000.0"],
  budget: ["100000", "500000", "1000000", "2000000", "5000000"],
  balance: ["100000", "500000", "1000000", "5000000", "10000000"],
};

export interface CustomKeypadProps {
  value: string;
  onChange: (val: string) => void;
  onSubmit?: () => void;
  onClose?: () => void;
  className?: string;
  quickOptions?: QuickOptionsType;
  /** @deprecated Use quickOptions="amounts" | "none" instead */
  showQuickChips?: boolean;
  /** Whether physical keyboard input is active while this keypad is mounted (default: true) */
  enablePhysicalKeyboard?: boolean;
  /** Whether pressing > / Enter on a math expression also invokes onSubmit immediately (default: false) */
  submitOnMathEvaluate?: boolean;
  /** Value to set when Clear (C / Delete) is pressed (default: "") */
  clearValue?: string;
}

/**
 * Formats a numeric or math expression string for display in CustomKeypad.
 * Preserves math operators (+, -, ×, ÷, *, /) and trailing decimals while
 * adding thousands separators to numeric segments.
 */
export function formatKeypadDisplay(val: string): string {
  if (!val) return "0";
  const tokens = val.split(/([+\-×÷*/])/);
  return tokens
    .map((token) => {
      if (!token || /^[+\-×÷*/]$/.test(token)) return token;
      const parts = token.split(".");
      parts[0] = parts[0].replace(/\D/g, "").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
      return parts.length > 1 ? `${parts[0]}.${parts[1]}` : parts[0];
    })
    .join("");
}

/**
 * Safely evaluates simple math expressions (+, -, *, /) without eval()
 * Protects against code injection and arithmetic overflow.
 */
export function safeEvaluateMath(expr: string): string {
  if (!expr) return "0";
  // Clean allowed characters only
  const sanitized = expr.replace(/×/g, "*").replace(/÷/g, "/").replace(/[^0-9.+\-*/]/g, "");
  if (!sanitized) return "0";

  try {
    // Tokenize into numbers and operators
    const tokens = sanitized.match(/([0-9.]+|[+\-*/])/g);
    if (!tokens) return "0";

    // Filter out trailing incomplete operators
    const validTokens = [...tokens];
    while (validTokens.length > 0 && /[+\-*/]/.test(validTokens[validTokens.length - 1])) {
      validTokens.pop();
    }
    if (validTokens.length === 0) return "0";

    // 1st pass: multiplication and division
    const intermediate: (number | string)[] = [];
    for (let i = 0; i < validTokens.length; i++) {
      const token = validTokens[i];
      if (token === "*" || token === "/") {
        const prev = intermediate.pop();
        const next = parseFloat(validTokens[++i]);
        if (typeof prev !== "number" || isNaN(next)) return "0";
        if (token === "*") intermediate.push(prev * next);
        else intermediate.push(next === 0 ? prev : prev / next);
      } else {
        intermediate.push(isNaN(Number(token)) ? token : Number(token));
      }
    }

    // 2nd pass: addition and subtraction
    let result = typeof intermediate[0] === "number" ? intermediate[0] : 0;
    for (let i = 1; i < intermediate.length; i += 2) {
      const op = intermediate[i];
      const next = intermediate[i + 1];
      if (typeof next === "number") {
        if (op === "+") result += next;
        else if (op === "-") result -= next;
      }
    }

    if (isNaN(result) || !isFinite(result)) return "0";
    // Round to 2 decimal places max
    const rounded = Math.round(result * 100) / 100;
    return String(Math.max(0, rounded));
  } catch {
    return "0";
  }
}

function resolveQuickOptions(
  quickOptions?: QuickOptionsType,
  showQuickChips?: boolean
): QuickOptionItem[] {
  if (quickOptions !== undefined) {
    if (Array.isArray(quickOptions)) return quickOptions;
    return QUICK_OPTION_PRESETS[quickOptions] ?? [];
  }
  if (showQuickChips === false) return [];
  return QUICK_OPTION_PRESETS.amounts;
}

export default function CustomKeypad({
  value,
  onChange,
  onSubmit,
  onClose,
  className = "",
  quickOptions,
  showQuickChips = true,
  enablePhysicalKeyboard = true,
  submitOnMathEvaluate = false,
  clearValue = "",
}: CustomKeypadProps) {
  const resolvedQuickOptions = resolveQuickOptions(quickOptions, showQuickChips);

  const handleKeyClick = (key: string) => {
    if (key === "C") {
      onChange(clearValue);
      return;
    }

    if (key === "BACKSPACE") {
      if (value.length > 0) {
        onChange(value.slice(0, -1));
      }
      return;
    }

    if (key === "SUBMIT") {
      const hasOperator = /[+×÷\-\*\/]/.test(value);
      if (hasOperator) {
        const evaluated = safeEvaluateMath(value);
        onChange(evaluated);
        if (submitOnMathEvaluate && onSubmit) {
          onSubmit();
        }
        return;
      }
      if (onSubmit) {
        onSubmit();
      }
      return;
    }

    if (key === "000") {
      if (!value || value === "0") {
        onChange("0");
      } else if (value.length < 12) {
        onChange(value + "000");
      }
      return;
    }

    if (key === ".") {
      if (!value) {
        onChange("0.");
      } else {
        const segments = value.split(/[+\-×÷*/]/);
        const currentSegment = segments[segments.length - 1] ?? "";
        if (!currentSegment.includes(".")) {
          onChange((currentSegment === "" ? value + "0" : value) + ".");
        }
      }
      return;
    }

    // Operators
    if (["+", "-", "×", "÷"].includes(key)) {
      if (!value) return;
      const lastChar = value[value.length - 1];
      if (["+", "-", "×", "÷", "*", "/"].includes(lastChar)) {
        onChange(value.slice(0, -1) + key);
      } else {
        onChange(value + key);
      }
      return;
    }

    // Digits 0-9: sanitize and check max length
    if (/^[0-9]$/.test(key)) {
      if (value === "0") {
        onChange(key);
      } else if (value.length < 15) {
        onChange(value + key);
      }
    }
  };

  // Keep latest handlers in refs so physical keyboard listener never goes stale
  // and works immediately without needing to click the keypad first.
  const handleKeyClickRef = useRef(handleKeyClick);
  handleKeyClickRef.current = handleKeyClick;

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!enablePhysicalKeyboard) return;

    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const activeEl = (document.activeElement || e.target) as HTMLElement | null;
      if (activeEl) {
        const tag = activeEl.tagName;
        if (tag === "TEXTAREA" || tag === "SELECT" || activeEl.isContentEditable) {
          return;
        }
        if (tag === "INPUT") {
          const inputEl = activeEl as HTMLInputElement;
          const isReadOnlyKeypadDisplay = inputEl.readOnly || inputEl.inputMode === "none";
          const isNonTextButton = ["button", "submit", "reset"].includes(inputEl.type);
          if (!isReadOnlyKeypadDisplay && !isNonTextButton) {
            return;
          }
        }
      }

      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current?.();
        return;
      }

      if (e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        handleKeyClickRef.current("SUBMIT");
        return;
      }

      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        handleKeyClickRef.current(e.key);
        return;
      }

      if (e.key === "." || e.key === ",") {
        e.preventDefault();
        e.stopPropagation();
        handleKeyClickRef.current(".");
        return;
      }

      if (e.key === "+" || e.key === "-" || e.key === "*" || e.key === "/") {
        e.preventDefault();
        e.stopPropagation();
        const op = e.key === "*" ? "×" : e.key === "/" ? "÷" : e.key;
        handleKeyClickRef.current(op);
        return;
      }

      if (e.key === "Backspace") {
        e.preventDefault();
        e.stopPropagation();
        handleKeyClickRef.current("BACKSPACE");
        return;
      }

      if (e.key === "c" || e.key === "C" || e.key === "Delete") {
        e.preventDefault();
        e.stopPropagation();
        handleKeyClickRef.current("C");
        return;
      }

      // Strictly block any other printable characters so only keypad numbers and symbols are accepted
      if (e.key.length === 1) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [enablePhysicalKeyboard]);

  const handleQuickChip = (item: QuickOptionItem) => {
    const raw = typeof item === "string" ? item : item.value;
    const num = parseFloat(raw);
    if (!isNaN(num)) {
      onChange(String(num));
    } else {
      onChange(raw);
    }
  };

  return (
    <div className={`w-full select-none ${className}`}>
      {/* Quick Options Row */}
      {resolvedQuickOptions.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-2 px-1">
          {resolvedQuickOptions.map((item) => {
            const label = typeof item === "string" ? item : item.label;
            const key = typeof item === "string" ? item : `${item.label}-${item.value}`;
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleQuickChip(item)}
                className="flex-shrink-0 px-4 py-1.5 rounded-full bg-[#202228] border border-white/6 hover:border-[var(--color-primary-border)] text-slate-300 text-xs font-semibold hover:text-white transition-all active:scale-95"
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      {/* Calculator Grid: 4 columns x 5 rows */}
      <div className="grid grid-cols-4 gap-2 pt-1">
        {/* Row 1 */}
        <button
          type="button"
          onClick={() => handleKeyClick("C")}
          className="h-13 rounded-2xl bg-[#22242b] active:bg-[#2c2f38] text-[var(--color-primary-light)] font-bold text-lg flex items-center justify-center transition-transform active:scale-95 shadow-sm"
        >
          C
        </button>
        <button
          type="button"
          onClick={() => handleKeyClick("÷")}
          className="h-13 rounded-2xl bg-[#22242b] active:bg-[#2c2f38] text-[var(--color-primary-light)] font-bold text-xl flex items-center justify-center transition-transform active:scale-95 shadow-sm"
        >
          ÷
        </button>
        <button
          type="button"
          onClick={() => handleKeyClick("×")}
          className="h-13 rounded-2xl bg-[#22242b] active:bg-[#2c2f38] text-[var(--color-primary-light)] font-bold text-xl flex items-center justify-center transition-transform active:scale-95 shadow-sm"
        >
          ×
        </button>
        <button
          type="button"
          onClick={() => handleKeyClick("BACKSPACE")}
          className="h-13 rounded-2xl bg-[#22242b] active:bg-[#2c2f38] text-[var(--color-primary-light)] font-bold flex items-center justify-center transition-transform active:scale-95 shadow-sm"
          aria-label="Backspace"
        >
          <Delete className="w-5 h-5 text-[var(--color-primary-light)]" />
        </button>

        {/* Row 2 */}
        <button
          type="button"
          onClick={() => handleKeyClick("7")}
          className="h-13 rounded-2xl bg-[#282a32] active:bg-[#343742] text-white font-bold text-xl flex items-center justify-center transition-transform active:scale-95 shadow-sm"
        >
          7
        </button>
        <button
          type="button"
          onClick={() => handleKeyClick("8")}
          className="h-13 rounded-2xl bg-[#282a32] active:bg-[#343742] text-white font-bold text-xl flex items-center justify-center transition-transform active:scale-95 shadow-sm"
        >
          8
        </button>
        <button
          type="button"
          onClick={() => handleKeyClick("9")}
          className="h-13 rounded-2xl bg-[#282a32] active:bg-[#343742] text-white font-bold text-xl flex items-center justify-center transition-transform active:scale-95 shadow-sm"
        >
          9
        </button>
        <button
          type="button"
          onClick={() => handleKeyClick("-")}
          className="h-13 rounded-2xl bg-[#22242b] active:bg-[#2c2f38] text-[var(--color-primary-light)] font-bold text-2xl flex items-center justify-center transition-transform active:scale-95 shadow-sm"
        >
          −
        </button>

        {/* Row 3 */}
        <button
          type="button"
          onClick={() => handleKeyClick("4")}
          className="h-13 rounded-2xl bg-[#282a32] active:bg-[#343742] text-white font-bold text-xl flex items-center justify-center transition-transform active:scale-95 shadow-sm"
        >
          4
        </button>
        <button
          type="button"
          onClick={() => handleKeyClick("5")}
          className="h-13 rounded-2xl bg-[#282a32] active:bg-[#343742] text-white font-bold text-xl flex items-center justify-center transition-transform active:scale-95 shadow-sm"
        >
          5
        </button>
        <button
          type="button"
          onClick={() => handleKeyClick("6")}
          className="h-13 rounded-2xl bg-[#282a32] active:bg-[#343742] text-white font-bold text-xl flex items-center justify-center transition-transform active:scale-95 shadow-sm"
        >
          6
        </button>
        <button
          type="button"
          onClick={() => handleKeyClick("+")}
          className="h-13 rounded-2xl bg-[#22242b] active:bg-[#2c2f38] text-[var(--color-primary-light)] font-bold text-2xl flex items-center justify-center transition-transform active:scale-95 shadow-sm"
        >
          +
        </button>

        {/* Rows 4 & 5 (Cols 1-3) + Big submit button spanning 2 rows in Col 4 */}
        <button
          type="button"
          onClick={() => handleKeyClick("1")}
          className="h-13 rounded-2xl bg-[#282a32] active:bg-[#343742] text-white font-bold text-xl flex items-center justify-center transition-transform active:scale-95 shadow-sm"
        >
          1
        </button>
        <button
          type="button"
          onClick={() => handleKeyClick("2")}
          className="h-13 rounded-2xl bg-[#282a32] active:bg-[#343742] text-white font-bold text-xl flex items-center justify-center transition-transform active:scale-95 shadow-sm"
        >
          2
        </button>
        <button
          type="button"
          onClick={() => handleKeyClick("3")}
          className="h-13 rounded-2xl bg-[#282a32] active:bg-[#343742] text-white font-bold text-xl flex items-center justify-center transition-transform active:scale-95 shadow-sm"
        >
          3
        </button>

        {/* Big submit button spanning Row 4 & Row 5 */}
        <button
          type="button"
          onClick={() => handleKeyClick("SUBMIT")}
          className="row-span-2 rounded-2xl bg-[var(--color-primary)] hover:brightness-110 active:brightness-95 text-white flex items-center justify-center transition-transform active:scale-95 shadow-lg cursor-pointer"
          style={{ boxShadow: "0 8px 20px -4px var(--color-primary-glow)" }}
          aria-label="Enter amount"
        >
          <ChevronRight className="w-8 h-8 text-white stroke-[2.5]" />
        </button>

        {/* Row 5 (Cols 1-3) */}
        <button
          type="button"
          onClick={() => handleKeyClick("0")}
          className="h-13 rounded-2xl bg-[#282a32] active:bg-[#343742] text-white font-bold text-xl flex items-center justify-center transition-transform active:scale-95 shadow-sm"
        >
          0
        </button>
        <button
          type="button"
          onClick={() => handleKeyClick("000")}
          className="h-13 rounded-2xl bg-[#282a32] active:bg-[#343742] text-white font-bold text-base flex items-center justify-center transition-transform active:scale-95 shadow-sm"
        >
          000
        </button>
        <button
          type="button"
          onClick={() => handleKeyClick(".")}
          className="h-13 rounded-2xl bg-[#282a32] active:bg-[#343742] text-white font-bold text-xl flex items-center justify-center transition-transform active:scale-95 shadow-sm"
        >
          .
        </button>
      </div>
    </div>
  );
}

export interface CustomKeypadDrawerProps extends CustomKeypadProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  currencyCode?: string;
  displayValue?: string;
  valueColorClassName?: string;
  banner?: React.ReactNode;
  footer?: React.ReactNode;
  overlayZIndexClass?: string;
  panelZIndexClass?: string;
  overlayClassName?: string;
  panelClassName?: string;
}

export function CustomKeypadDrawer({
  isOpen,
  onClose,
  title = "Amount",
  currencyCode,
  displayValue,
  valueColorClassName = "text-[var(--color-primary-light)]",
  banner,
  footer,
  overlayZIndexClass = "z-[75]",
  panelZIndexClass = "z-[80]",
  overlayClassName = "bg-black/40",
  panelClassName = "",
  value,
  onChange,
  onSubmit,
  className,
  quickOptions,
  showQuickChips,
  enablePhysicalKeyboard = true,
  submitOnMathEvaluate = false,
  clearValue = "",
}: CustomKeypadDrawerProps) {
  // Blur any previously focused trigger button when the drawer opens
  // so Enter/Space immediately belongs to the keypad without clicking background buttons.
  useEffect(() => {
    if (isOpen && typeof document !== "undefined") {
      const activeEl = document.activeElement;
      if (activeEl instanceof HTMLElement && activeEl.tagName === "BUTTON") {
        activeEl.blur();
      }
    }
  }, [isOpen]);

  const drawerContent = (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            key="custom-keypad-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={onClose}
            className={`fixed inset-0 ${overlayZIndexClass} ${overlayClassName}`}
          />
          <motion.div
            key="custom-keypad-panel"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 350 }}
            className={`fixed bottom-0 left-0 right-0 ${panelZIndexClass} w-full max-w-lg mx-auto bg-[#18191f] border-t border-white/10 rounded-t-3xl shadow-2xl px-4 pt-3 pb-safe ${panelClassName}`}
          >
            <div className="flex justify-center mb-3">
              <div className="w-10 h-1 rounded-full bg-white/20" />
            </div>
            <div className="flex items-center justify-between px-2 pb-3 border-b border-white/6 mb-2">
              <span className="text-slate-400 text-xs font-semibold uppercase tracking-wider">
                {title}
              </span>
              <div className="flex items-center gap-2">
                {currencyCode && (
                  <span className="text-xs font-bold text-slate-400 bg-white/6 px-2 py-0.5 rounded-lg">
                    {currencyCode}
                  </span>
                )}
                <span className={`text-2xl font-extrabold tracking-tight ${valueColorClassName}`}>
                  {displayValue ?? formatKeypadDisplay(value)}
                </span>
              </div>
            </div>
            {banner}
            <CustomKeypad
              value={value}
              onChange={onChange}
              onSubmit={onSubmit}
              onClose={onClose}
              className={className}
              quickOptions={quickOptions}
              showQuickChips={showQuickChips}
              enablePhysicalKeyboard={enablePhysicalKeyboard}
              submitOnMathEvaluate={submitOnMathEvaluate}
              clearValue={clearValue}
            />
            {footer}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );

  if (typeof document === "undefined") return null;
  return createPortal(drawerContent, document.body);
}
