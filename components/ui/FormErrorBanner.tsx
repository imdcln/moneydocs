"use client";

import type { RefObject } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { AlertCircle, X } from "lucide-react";

interface FormErrorBannerProps {
  message: string;
  onDismiss?: () => void;
  dismissLabel?: string;
  focusRef?: RefObject<HTMLDivElement | null>;
  className?: string;
}

/**
 * Pinned, dismissible error banner for forms and modal sheets.
 * Place outside the scrollable body (`flex-shrink-0`) so errors remain
 * immediately visible regardless of scroll position or keyboard state.
 */
export default function FormErrorBanner({
  message,
  onDismiss,
  dismissLabel = "Dismiss error",
  focusRef,
  className = "",
}: FormErrorBannerProps) {
  return (
    <AnimatePresence initial={false}>
      {message && (
        <motion.div
          key="form-error-banner"
          ref={focusRef}
          role="alert"
          aria-live="assertive"
          tabIndex={-1}
          initial={{ opacity: 0, y: -8, height: 0 }}
          animate={{ opacity: 1, y: 0, height: "auto" }}
          exit={{ opacity: 0, y: -8, height: 0 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          className={`flex-shrink-0 overflow-hidden outline-none ${className}`}
        >
          <div className="flex items-start gap-2.5 rounded-2xl bg-red-500/12 border border-red-500/35 px-3.5 py-2.5 text-red-200 shadow-lg shadow-black/20">
            <AlertCircle
              className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <p className="flex-1 text-xs leading-relaxed font-medium break-words">
              {message}
            </p>
            {onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                aria-label={dismissLabel}
                className="w-6 h-6 -my-0.5 -mr-1 rounded-full flex items-center justify-center text-red-300/80 hover:text-white hover:bg-red-500/20 transition-colors flex-shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
