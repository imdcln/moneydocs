export const WRAPPED_DEMO_EMAILS = ["declane.docs@gmail.com"] as const;

const WRAPPED_TIMEZONE = "Asia/Taipei";

export function isWrappedDemoEmail(email?: string | null): boolean {
  if (!email || typeof email !== "string") return false;
  const normalized = email.trim().toLowerCase();
  return (WRAPPED_DEMO_EMAILS as readonly string[]).includes(normalized);
}

function getDatePartsInTimezone(date: Date, timeZone: string): {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
} {
  try {
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "numeric",
      day: "numeric",
    });
    const parts = formatter.formatToParts(date);
    const year = Number(parts.find((p) => p.type === "year")?.value);
    const month = Number(parts.find((p) => p.type === "month")?.value);
    const day = Number(parts.find((p) => p.type === "day")?.value);
    if (Number.isFinite(year) && Number.isFinite(month) && Number.isFinite(day)) {
      return { year, month, day };
    }
  } catch {
    // Fallback to runtime local date if Intl timezone lookup fails
  }
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
  };
}

/**
 * Seasonal availability window for Money Docs Wrapped:
 * - Automatically visible to EVERY user from December 30 through January 30 (inclusive).
 * - Outside that window, visible only to allowlisted developer emails for demo/testing.
 */
export function getWrappedAvailability(now: Date = new Date()): {
  isPublicWindow: boolean;
  wrappedYear: number;
} {
  const { year, month, day } = getDatePartsInTimezone(now, WRAPPED_TIMEZONE);

  // Dec 30 - Dec 31: Wrapped for the current year (e.g. Dec 30, 2026 -> 2026)
  if (month === 12 && day >= 30) {
    return { isPublicWindow: true, wrappedYear: year };
  }

  // Jan 1 - Jan 30: Wrapped for the just-ended year (e.g. Jan 15, 2027 -> 2026)
  if (month === 1 && day <= 30) {
    return { isPublicWindow: true, wrappedYear: year - 1 };
  }

  // Outside public window: default target year for dev preview
  return { isPublicWindow: false, wrappedYear: year };
}

export function canAccessWrapped(
  email?: string | null,
  now: Date = new Date()
): {
  allowed: boolean;
  isDevDemo: boolean;
  isPublicWindow: boolean;
  wrappedYear: number;
} {
  const { isPublicWindow, wrappedYear } = getWrappedAvailability(now);
  const isDevDemo = isWrappedDemoEmail(email);
  return {
    allowed: isPublicWindow || isDevDemo,
    isDevDemo,
    isPublicWindow,
    wrappedYear,
  };
}
