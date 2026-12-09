// ─── Multi-Currency & Exchange Rate Utility ──────────────────────────────────
// Uses https://frankfurter.dev/ (v2 API) as primary source
// Aggregates rates from 100+ central banks and official sources (including TWD, VND, IDR, etc.)
// Primary: https://api.frankfurter.dev/v2/rates?base={base}
// Fallback: fawazahmed0/exchange-api (jsDelivr CDN & Cloudflare Pages)
// Secondary Fallback: Frankfurter v1 (api.frankfurter.dev/v1/latest)

const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

interface RatesCache {
  rates: Record<string, number>;
  fetchedAt: number;
  base: string;
  date?: string;
}

const ratesCacheMap: Record<string, RatesCache> = {};

export const SUPPORTED_CURRENCIES = [
  "IDR",
  "USD",
  "TWD",
  "EUR",
  "GBP",
  "JPY",
  "SGD",
  "MYR",
  "AUD",
  "CAD",
  "CNY",
  "THB",
  "VND",
] as const;

export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

export interface CurrencyMetadata {
  code: SupportedCurrency;
  displayCode: string; // UI label (e.g. NTD instead of TWD)
  name: string;
  symbol: string;
  flag: string;
  decimals: number;
}

export const CURRENCY_INFO: Record<SupportedCurrency, CurrencyMetadata> = {
  IDR: { code: "IDR", displayCode: "IDR", name: "Indonesian Rupiah", symbol: "Rp", flag: "🇮🇩", decimals: 0 },
  USD: { code: "USD", displayCode: "USD", name: "US Dollar", symbol: "$", flag: "🇺🇸", decimals: 2 },
  TWD: { code: "TWD", displayCode: "NTD", name: "New Taiwan Dollar", symbol: "NT$", flag: "🇹🇼", decimals: 0 },
  EUR: { code: "EUR", displayCode: "EUR", name: "Euro", symbol: "€", flag: "🇪🇺", decimals: 2 },
  GBP: { code: "GBP", displayCode: "GBP", name: "British Pound", symbol: "£", flag: "🇬🇧", decimals: 2 },
  JPY: { code: "JPY", displayCode: "JPY", name: "Japanese Yen", symbol: "¥", flag: "🇯🇵", decimals: 0 },
  SGD: { code: "SGD", displayCode: "SGD", name: "Singapore Dollar", symbol: "$", flag: "🇸🇬", decimals: 2 },
  MYR: { code: "MYR", displayCode: "MYR", name: "Malaysian Ringgit", symbol: "RM", flag: "🇲🇾", decimals: 2 },
  AUD: { code: "AUD", displayCode: "AUD", name: "Australian Dollar", symbol: "$", flag: "🇦🇺", decimals: 2 },
  CAD: { code: "CAD", displayCode: "CAD", name: "Canadian Dollar", symbol: "$", flag: "🇨🇦", decimals: 2 },
  CNY: { code: "CNY", displayCode: "CNY", name: "Chinese Yuan", symbol: "¥", flag: "🇨🇳", decimals: 2 },
  THB: { code: "THB", displayCode: "THB", name: "Thai Baht", symbol: "฿", flag: "🇹🇭", decimals: 2 },
  VND: { code: "VND", displayCode: "VND", name: "Vietnamese Dong", symbol: "₫", flag: "🇻🇳", decimals: 0 },
};

/** Returns the currency symbol (e.g. "NT$" for TWD/NTD, "$" for USD, SGD, AUD, CAD) */
export function getCurrencySymbol(code: string): string {
  const upper = (code || "IDR").toUpperCase();
  if (upper === "TWD" || upper === "NTD") {
    return "NT$";
  }
  if (upper === "USD" || upper === "SGD" || upper === "AUD" || upper === "CAD") {
    return "$";
  }
  const meta = CURRENCY_INFO[upper as SupportedCurrency];
  if (meta?.symbol) return meta.symbol;
  if (meta?.name.toLowerCase().includes("dollar")) return "$";
  return meta?.symbol ?? code;
}

/** Returns the display code (e.g. "NTD" for TWD) */
export function getCurrencyDisplayCode(code: string): string {
  const upper = (code || "IDR").toUpperCase();
  if (upper === "TWD" || upper === "NTD") return "NTD";
  const meta = CURRENCY_INFO[upper as SupportedCurrency];
  return meta?.displayCode ?? upper;
}

/** Normalizes raw currency rates map, setting base=1 and aliasing NTD to TWD. */
function normalizeRates(
  rawRates: Record<string, unknown>,
  normBase: string
): Record<string, number> {
  const rates: Record<string, number> = {};
  for (const [key, val] of Object.entries(rawRates)) {
    if (typeof val === "number" && !isNaN(val)) {
      rates[key.toUpperCase()] = val;
    }
  }

  rates[normBase] = 1;

  if (normBase === "TWD" || normBase === "NTD") {
    rates["TWD"] = 1;
    rates["NTD"] = 1;
  } else if (rates["TWD"] !== undefined) {
    rates["NTD"] = rates["TWD"];
  }

  return rates;
}

/**
 * Fetches exchange rates relative to a given base (default: USD).
 * - Primary: Frankfurter v2 (https://api.frankfurter.dev/v2/rates?base={base})
 * - Fallback 1: fawazahmed0/exchange-api (jsDelivr CDN & Cloudflare Pages)
 * - Fallback 2: Frankfurter v1 (https://api.frankfurter.dev/v1/latest?base={base})
 *
 * Supports precise exchange rates for 100+ currencies including TWD, VND, IDR, etc.
 */
export async function getExchangeRates(base = "USD", forceRefresh = false): Promise<Record<string, number>> {
  const normBase = (base === "NTD" ? "TWD" : base || "USD").toUpperCase();
  const baseKey = normBase.toLowerCase();
  const now = Date.now();

  const cached = ratesCacheMap[normBase];
  if (!forceRefresh && cached && now - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.rates;
  }

  const fetchWithTimeout = async (url: string, timeoutMs = 6000) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, {
        signal: controller.signal,
        ...(forceRefresh ? { cache: "no-store" } : { next: { revalidate: 3600 } }),
      });
    } finally {
      clearTimeout(timer);
    }
  };

  // Try 1: Frankfurter v2 API (https://frankfurter.dev/)
  try {
    const frankfurterV2Url = `https://api.frankfurter.dev/v2/rates?base=${normBase}`;
    const res = await fetchWithTimeout(frankfurterV2Url, 6000);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        const rawRates: Record<string, unknown> = {};
        for (const item of data) {
          if (item && typeof item.quote === "string" && typeof item.rate === "number") {
            rawRates[item.quote] = item.rate;
          }
        }
        if (Object.keys(rawRates).length > 0) {
          const rates = normalizeRates(rawRates, normBase);
          ratesCacheMap[normBase] = {
            rates,
            fetchedAt: now,
            base: normBase,
            date: typeof data[0]?.date === "string" ? data[0].date : undefined,
          };
          return rates;
        }
      }
    }
  } catch (err) {
    console.error("[currency] Primary Frankfurter v2 fetch failed:", err);
  }

  // Try 2: fawazahmed0/exchange-api (jsDelivr CDN & Cloudflare Pages fallback)
  const fallbackEndpoints = [
    `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/${baseKey}.min.json`,
    `https://latest.currency-api.pages.dev/v1/currencies/${baseKey}.min.json`,
  ];

  for (const url of fallbackEndpoints) {
    try {
      const res = await fetchWithTimeout(url, 6000);
      if (!res.ok) continue;

      const data = await res.json();
      const rawRates = data?.[baseKey];

      if (rawRates && typeof rawRates === "object") {
        const rates = normalizeRates(rawRates, normBase);
        ratesCacheMap[normBase] = {
          rates,
          fetchedAt: now,
          base: normBase,
          date: data?.date,
        };
        return rates;
      }
    } catch {
      // Try next endpoint
    }
  }

  // Try 3: Frankfurter v1 API as a secondary backup
  try {
    const frankfurterV1Url = `https://api.frankfurter.dev/v1/latest?base=${normBase}`;
    const res = await fetchWithTimeout(frankfurterV1Url, 5000);
    if (res.ok) {
      const data = await res.json();
      const rates = normalizeRates(data?.rates ?? {}, normBase);

      if (!rates["TWD"]) {
        const usdRate = rates["USD"] ?? 1;
        rates["TWD"] = usdRate * 32.85;
      }
      if (!rates["NTD"]) {
        rates["NTD"] = rates["TWD"];
      }
      if (!rates["VND"]) {
        const usdRate = rates["USD"] ?? 1;
        rates["VND"] = usdRate * 25537;
      }

      ratesCacheMap[normBase] = {
        rates,
        fetchedAt: now,
        base: normBase,
        date: data?.date,
      };
      return rates;
    }
  } catch (err) {
    console.error("[currency] Secondary Frankfurter v1 fallback failed:", err);
  }

  // Return any existing memory cache (even if expired)
  if (cached?.rates) {
    return cached.rates;
  }
  const anyCache = Object.values(ratesCacheMap)[0];
  if (anyCache?.rates) {
    return anyCache.rates;
  }

  // Fallback static rates relative to USD if all network requests fail
  return {
    USD: 1,
    IDR: 18100,
    TWD: 32.85,
    NTD: 32.85,
    EUR: 0.896,
    GBP: 0.747,
    JPY: 158.3,
    SGD: 1.28,
    MYR: 4.06,
    AUD: 1.45,
    CAD: 1.41,
    CNY: 6.67,
    THB: 33.47,
    VND: 25537,
  };
}

/**
 * Converts an amount from `fromCurrency` to `toCurrency` using USD-based rates.
 */
export function convertCurrency(
  amount: number,
  fromCurrency: string,
  toCurrency: string,
  rates: Record<string, number> = {}
): number {
  const normFrom = (fromCurrency === "NTD" ? "TWD" : fromCurrency || "IDR").toUpperCase();
  const normTo = (toCurrency === "NTD" ? "TWD" : toCurrency || "IDR").toUpperCase();
  if (normFrom === normTo || !amount) return amount;

  // Default fallbacks if rates are missing
  const fromRate = rates[normFrom] || (normFrom === "IDR" ? 18100 : normFrom === "TWD" ? 32.85 : 1);
  const toRate = rates[normTo] || (normTo === "IDR" ? 18100 : normTo === "TWD" ? 32.85 : 1);

  // Convert from -> Base -> to
  const amountInUSD = amount / fromRate;
  return amountInUSD * toRate;
}

/**
 * Converts an amount from `fromCurrency` to IDR (kept for backwards compatibility).
 */
export function convertToIDR(
  amount: number,
  fromCurrency: string,
  rates: Record<string, number>
): number {
  return convertCurrency(amount, fromCurrency, "IDR", rates);
}

/**
 * Formats a number with standard commas every 1,000.
 */
export function formatThousands(value: number | string): string {
  if (value === "" || value === undefined || value === null) return "";
  const num = typeof value === "number" ? value : parseFloat(value.toString().replace(/,/g, ""));
  if (isNaN(num)) return "";
  const parts = value.toString().split(".");
  parts[0] = parts[0].replace(/\D/g, "").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return parts.length > 1 ? `${parts[0]}.${parts[1].slice(0, 2)}` : parts[0];
}

/**
 * Formats a currency value with its symbol and locale formatting.
 * e.g. formatMoney(1158.76, "USD") => "$ 1,158.76"
 * e.g. formatMoney(37009, "TWD") => "$ 37,009"
 * e.g. formatMoney(1500000, "IDR") => "Rp 1.500.000"
 */
export function formatMoney(amount: number, currencyCode: string = "IDR", showSymbol = true): string {
  const rawCode = (currencyCode || "IDR").toUpperCase();
  const code = rawCode === "NTD" ? "TWD" : rawCode;
  const meta = CURRENCY_INFO[code as SupportedCurrency] || { symbol: rawCode, decimals: 2 };
  const symbol = getCurrencySymbol(code);
  const decimals = meta.decimals ?? 2;

  const formattedNum = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(amount);

  if (!showSymbol) return formattedNum;
  return `${symbol} ${formattedNum}`;
}

/**
 * Backwards compatibility helper
 */
export function formatIDR(amount: number): string {
  return formatMoney(amount, "IDR");
}
