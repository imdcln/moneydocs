import { formatMoney, getCurrencyDisplayCode } from "@/lib/currency";
import { CATEGORY_NAME_ID, type AppLanguage } from "@/lib/i18n";
import type { ThemeColorConfig } from "@/lib/theme";
import type { WrappedData } from "@/lib/wrappedData";

export const WRAPPED_MONTH_SHORT_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

export const WRAPPED_MONTH_FULL_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

export const WRAPPED_DAY_SHORT_ID = [
  "Min",
  "Sen",
  "Sel",
  "Rab",
  "Kam",
  "Jum",
  "Sab",
] as const;

export const WRAPPED_DAY_FULL_ID = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
] as const;

export const WRAPPED_PERSONA_TAGLINE_ID: Record<string, string> = {
  blank_canvas:
    "Catatan masih sepi tahun ini. Setiap cerita keuangan hebat dimulai dari entri #1.",
  stealth_architect:
    "Pemasukan tenang, disiplin kuat, dan surplus yang tumbuh dengan rapi.",
  generous_banker:
    "Suka menalangi teman, catatan tetap rapi, dan semua klaim selalu terpantau.",
  culinary_strategist:
    "Makan enak, minuman favorit, tapi tabungan tetap aman di jalur hijau.",
  balanced_navigator:
    "Menikmati tahun penuh warna tanpa melenceng dari rencana keuangan.",
  main_character:
    "Pengalaman utama, selera tajam, semua struk tercatat rapi seperti pro.",
  weekend_headliner:
    "Fokus di hari kerja, lalu Jumat sampai Minggu jadi waktu terbaikmu.",
  boba_connoisseur:
    "Ikut menjaga kedai kopi lokal tetap ramai satu transaksi demi satu transaksi.",
  plot_twist_optimizer:
    "Setiap transaksi tercatat rapi, mengubah data harian jadi arah yang jelas.",
};

export function translateWrappedCategory(name: string, language: AppLanguage): string {
  if (language !== "id") return name;
  return CATEGORY_NAME_ID[name] ?? name;
}

export function translateWrappedPersonaTagline(
  personaId: string,
  fallbackTagline: string,
  language: AppLanguage
): string {
  if (language !== "id") return fallbackTagline;
  return WRAPPED_PERSONA_TAGLINE_ID[personaId] ?? fallbackTagline;
}

function formatSignedExportMoney(amount: number, currency: string): string {
  const abs = Math.abs(amount);
  const formatted = formatMoney(abs, currency);
  return amount < 0 ? `-${formatted}` : formatted;
}

function formatCompactExportMoney(amount: number, currency: string): string {
  const abs = Math.abs(amount);
  const displayCode = getCurrencyDisplayCode(currency);
  const prefix =
    displayCode === "NTD"
      ? "NT$"
      : displayCode === "IDR"
      ? "Rp"
      : displayCode === "USD" ||
        displayCode === "SGD" ||
        displayCode === "AUD" ||
        displayCode === "CAD"
      ? "$"
      : displayCode === "JPY" || displayCode === "CNY"
      ? "¥"
      : displayCode === "EUR"
      ? "€"
      : displayCode === "GBP"
      ? "£"
      : displayCode;

  const sign = amount < 0 ? "-" : "";

  if (abs >= 1_000_000_000) {
    return `${sign}${prefix} ${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}B`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${prefix} ${(abs / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (abs >= 10_000) {
    return `${sign}${prefix} ${(abs / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return formatSignedExportMoney(amount, currency);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let result = text;
  while (result.length > 1 && ctx.measureText(`${result}...`).width > maxWidth) {
    result = result.slice(0, -1);
  }
  return `${result}...`;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function hexToRgba(hex: string, alpha: number): string {
  const cleaned = hex.replace("#", "").trim();
  if (cleaned.length !== 6) return `rgba(16, 185, 129, ${alpha})`;
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Generates a high-resolution PNG matching the web Final Recap card layout exactly.
 * All vertical coordinates flow top-to-bottom so text can never overlap.
 */
export async function downloadWrappedRecapPng(params: {
  data: WrappedData;
  theme: ThemeColorConfig;
  userName: string;
  language?: AppLanguage;
}): Promise<void> {
  const { data, theme, userName, language = "en" } = params;
  const isId = language === "id";

  if (typeof document !== "undefined" && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback fonts
    }
  }

  const fontSans =
    'Inter, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const fontHeading =
    '"Plus Jakarta Sans", Inter, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

  // Canvas matches the web card proportions cleanly (1080 wide, centered card)
  const width = 1080;
  const cardX = 64;
  const cardW = width - cardX * 2; // 952
  const padX = 56;
  const innerX = cardX + padX;
  const innerW = cardW - padX * 2; // 840
  const isSurplus = data.netSurplus >= 0;
  const currencyCode = getCurrencyDisplayCode(data.currency);
  const firstName = (userName || "Member").trim().split(/\s+/)[0] || "Member";

  // Pre-measure persona tagline lines so height is always exact
  const measureCanvas = document.createElement("canvas");
  const mctx = measureCanvas.getContext("2d");
  if (!mctx) throw new Error("Canvas context unavailable");

  const badgeBox = 112;
  const personaGap = 32;
  const personaW = innerW - badgeBox - personaGap;
  const localizedTagline = translateWrappedPersonaTagline(
    data.persona.id,
    data.persona.tagline,
    language
  );
  mctx.font = `500 24px ${fontSans}`;
  const taglineLines = wrapText(mctx, localizedTagline, personaW, 3);

  // Calculate exact inner height dynamically (zero overlap guaranteed)
  const topPad = 56;
  const headerH = 52;
  const afterHeaderGap = 40;
  const personaTextH = 26 + 12 + 48 + 12 + taglineLines.length * 32;
  const personaBlockH = Math.max(badgeBox, personaTextH);
  const afterPersonaGap = 40;
  const tileGap = 20;
  const tileW = (innerW - tileGap) / 2;
  const tileH = 140;
  const gridH = tileH * 2 + tileGap;
  const afterGridGap = 36;

  const hasCats = data.topCategories.length > 0;
  const catsSectionH = hasCats
    ? 28 + 26 + 18 + data.topCategories.length * 46 - 10
    : 0;
  const afterCatsGap = hasCats ? 36 : 0;

  const highlightsSectionH = 28 + 38 + 18 + 38;
  const afterHighlightsGap = 32;
  const footerDividerGap = 28;
  const footerTextH = 30;
  const bottomPad = 48;

  const cardH =
    topPad +
    headerH +
    afterHeaderGap +
    personaBlockH +
    afterPersonaGap +
    gridH +
    afterGridGap +
    catsSectionH +
    afterCatsGap +
    highlightsSectionH +
    afterHighlightsGap +
    footerDividerGap +
    footerTextH +
    bottomPad;

  const outerPadY = 110;
  const height = Math.max(1220, cardH + outerPadY * 2);
  const cardY = Math.round((height - cardH) / 2);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable");

  // Dark surface colors matching the web summary card
  const bgMain = "#0b0d12";
  const cardBg = "rgba(18, 21, 29, 0.94)";
  const tileBg = "rgba(255, 255, 255, 0.045)";
  const cardBorder = "rgba(255, 255, 255, 0.1)";
  const dividerColor = "rgba(255, 255, 255, 0.1)";
  const textPrimary = "#f8fafc";
  const textSecondary = "#cbd5e1";
  const textMuted = "#94a3b8";
  const themeAccentText = theme.primaryLight;

  // 1. Background + Theme Radial Glows
  ctx.fillStyle = bgMain;
  ctx.fillRect(0, 0, width, height);

  const glow1 = ctx.createRadialGradient(200, 180, 40, 200, 180, 620);
  glow1.addColorStop(0, hexToRgba(theme.primary, 0.34));
  glow1.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, width, height);

  const glow2 = ctx.createRadialGradient(880, height - 180, 40, 880, height - 180, 560);
  glow2.addColorStop(0, hexToRgba(theme.primaryLight, 0.24));
  glow2.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, width, height);

  // 2. Main Recap Card
  const cardR = 54;
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.72)";
  ctx.shadowBlur = 64;
  ctx.shadowOffsetY = 24;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardR);
  ctx.fillStyle = cardBg;
  ctx.fill();
  ctx.restore();

  // Top theme gradient bar clipped to rounded card top
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardR);
  ctx.clip();
  const barGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY);
  barGrad.addColorStop(0, theme.primaryDark);
  barGrad.addColorStop(0.5, theme.primary);
  barGrad.addColorStop(1, theme.primaryLight);
  ctx.fillStyle = barGrad;
  ctx.fillRect(cardX, cardY, cardW, 13);
  ctx.restore();

  // Card border
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardR);
  ctx.lineWidth = 2;
  ctx.strokeStyle = hexToRgba(theme.primary, 0.42);
  ctx.stroke();

  let y = cardY + topPad;

  // 3. Header row (matches web card exactly)
  const logoImg = await loadImage("/assets/icons/MoneyDocs_Logomark_Square.png");
  const logoSize = 48;
  if (logoImg) {
    ctx.save();
    drawRoundedRect(ctx, innerX, y + 2, logoSize, logoSize, 12);
    ctx.clip();
    ctx.drawImage(logoImg, innerX, y + 2, logoSize, logoSize);
    ctx.restore();
    drawRoundedRect(ctx, innerX, y + 2, logoSize, logoSize, 12);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = cardBorder;
    ctx.stroke();
  }

  const labelX = logoImg ? innerX + logoSize + 18 : innerX;
  ctx.fillStyle = themeAccentText;
  ctx.font = `800 22px ${fontSans}`;
  ctx.fillText(`MONEY DOCS WRAPPED · ${data.year}`, labelX, y + 34);

  y += headerH + afterHeaderGap;

  // 4. Persona Block (matches web card exactly)
  drawRoundedRect(ctx, innerX, y, badgeBox, badgeBox, 32);
  ctx.fillStyle = hexToRgba(theme.primary, 0.14);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = hexToRgba(theme.primary, 0.34);
  ctx.stroke();

  ctx.font = `54px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(data.persona.emoji, innerX + badgeBox / 2, y + badgeBox / 2 + 3);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  const personaX = innerX + badgeBox + personaGap;
  ctx.fillStyle = themeAccentText;
  ctx.font = `800 18px ${fontSans}`;
  ctx.fillText(data.persona.badge, personaX, y + 20);

  ctx.fillStyle = textPrimary;
  ctx.font = `800 44px ${fontHeading}`;
  ctx.fillText(truncateText(ctx, data.persona.title, personaW), personaX, y + 72);

  ctx.fillStyle = textSecondary;
  ctx.font = `500 24px ${fontSans}`;
  taglineLines.forEach((line, idx) => {
    ctx.fillText(line, personaX, y + 112 + idx * 32);
  });

  y += personaBlockH + afterPersonaGap;

  // 5. 2x2 Key Financial Grid (exact same labels & values as web card)
  const stats: Array<{ label: string; value: string; color: string }> = [
    {
      label: isId ? "PEMASUKAN" : "INCOME",
      value: formatCompactExportMoney(data.totalIncome, data.currency),
      color: "#6ee7b7",
    },
    {
      label: isId ? "PENGELUARAN" : "EXPENSES",
      value: formatCompactExportMoney(data.totalExpenses, data.currency),
      color: "#fda4af",
    },
    {
      label: isSurplus
        ? isId
          ? "SURPLUS BERSIH"
          : "NET SURPLUS"
        : isId
        ? "DEFISIT BERSIH"
        : "NET DEFICIT",
      value: `${isSurplus && data.netSurplus > 0 ? "+" : ""}${formatCompactExportMoney(
        data.netSurplus,
        data.currency
      )}`,
      color: textPrimary,
    },
    {
      label: isSurplus
        ? isId
          ? "RASIO TABUNGAN"
          : "SAVINGS RATE"
        : isId
        ? "RASIO DEFISIT"
        : "DEFICIT RATE",
      value: `${data.savingsRate.toFixed(1)}%`,
      color: themeAccentText,
    },
  ];

  stats.forEach((stat, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const tx = innerX + col * (tileW + tileGap);
    const ty = y + row * (tileH + tileGap);

    drawRoundedRect(ctx, tx, ty, tileW, tileH, 32);
    ctx.fillStyle = tileBg;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = cardBorder;
    ctx.stroke();

    ctx.fillStyle = textMuted;
    ctx.font = `800 18px ${fontSans}`;
    ctx.fillText(stat.label, tx + 30, ty + 46);

    ctx.fillStyle = stat.color;
    ctx.font = `800 42px ${fontHeading}`;
    ctx.fillText(truncateText(ctx, stat.value, tileW - 60), tx + 30, ty + 104);
  });

  y += gridH + afterGridGap;

  // 6. Top 3 Categories (exact compact dot-list matching web card)
  if (hasCats) {
    ctx.fillStyle = dividerColor;
    ctx.fillRect(innerX, y, innerW, 2);
    y += 28;

    ctx.fillStyle = textMuted;
    ctx.font = `800 18px ${fontSans}`;
    ctx.fillText("TOP CATEGORIES", innerX, y + 18);
    y += 44;

    const dotColors = [theme.primaryLight, theme.primary, theme.primaryDark];
    data.topCategories.forEach((cat, idx) => {
      const centerY = y + 18;
      ctx.beginPath();
      ctx.arc(innerX + 9, centerY - 2, 8, 0, Math.PI * 2);
      ctx.fillStyle = dotColors[idx] ?? theme.primary;
      ctx.fill();

      ctx.fillStyle = textPrimary;
      ctx.font = `600 26px ${fontSans}`;
      ctx.fillText(
        truncateText(
          ctx,
          `${idx + 1}. ${translateWrappedCategory(cat.name, language)}`,
          innerW - 140
        ),
        innerX + 32,
        y + 24
      );

      ctx.fillStyle = textSecondary;
      ctx.font = `700 26px ${fontSans}`;
      ctx.textAlign = "right";
      ctx.fillText(`${cat.percentage.toFixed(0)}%`, innerX + innerW, y + 24);
      ctx.textAlign = "left";

      y += 46;
    });

    y += afterCatsGap - 10;
  }

  // 7. Quick Highlight Chips (inline label + bold value, matching web card 1:1)
  ctx.fillStyle = dividerColor;
  ctx.fillRect(innerX, y, innerW, 2);
  y += 28;

  const peakMonthLabel = data.mostActiveMonth
    ? isId
      ? WRAPPED_MONTH_SHORT_ID[data.mostActiveMonth.monthIndex]
      : data.mostActiveMonth.label
    : isId
    ? "Tidak ada"
    : "None";
  const peakDayLabel = data.highestAvgSpendDay
    ? isId
      ? WRAPPED_DAY_SHORT_ID[data.highestAvgSpendDay.dayIndex]
      : data.highestAvgSpendDay.shortName
    : isId
    ? "Tidak ada"
    : "None";

  const highlights: Array<{ label: string; value: string }> = [
    { label: isId ? "Catatan: " : "Entries: ", value: data.totalTransactions.toLocaleString() },
    { label: isId ? "Bulan Puncak: " : "Peak Month: ", value: peakMonthLabel },
    {
      label: isId ? "Tempat Teratas: " : "Top Spot: ",
      value: data.mostFrequentMerchant?.name ?? (isId ? "Tidak ada" : "None"),
    },
    { label: isId ? "Hari Puncak: " : "Peak Day: ", value: peakDayLabel },
  ];

  highlights.forEach((item, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const hx = innerX + col * (tileW + tileGap);
    const hy = y + row * 50 + 26;

    ctx.font = `500 24px ${fontSans}`;
    ctx.fillStyle = textMuted;
    ctx.fillText(item.label, hx, hy);

    const labelW = ctx.measureText(item.label).width;
    ctx.font = `700 24px ${fontSans}`;
    ctx.fillStyle = textPrimary;
    ctx.fillText(truncateText(ctx, item.value, tileW - labelW - 8), hx + labelW, hy);
  });

  y += highlightsSectionH - 28 + afterHighlightsGap;

  // 8. Footer Signature (exact same format as web card: "Lent ... · Claim ..." | "Name · IDR")
  ctx.fillStyle = dividerColor;
  ctx.fillRect(innerX, y, innerW, 2);
  y += footerDividerGap + 24;

  const rightText = `${firstName} · ${currencyCode}`;
  ctx.font = `800 24px ${fontHeading}`;
  const rightW = ctx.measureText(rightText).width;
  ctx.fillStyle = themeAccentText;
  ctx.textAlign = "right";
  ctx.fillText(rightText, innerX + innerW, y);
  ctx.textAlign = "left";

  const leftText = data.receivables.hasAny
    ? `Lent ${formatCompactExportMoney(
        data.receivables.lentTotal,
        data.currency
      )} · Claim ${formatCompactExportMoney(
        data.receivables.claimableTotal,
        data.currency
      )}`
    : isId
    ? "Catatan Seimbang"
    : "Balanced Ledger";
  ctx.font = `600 22px ${fontSans}`;
  ctx.fillStyle = textMuted;
  ctx.fillText(truncateText(ctx, leftText, innerW - rightW - 28), innerX, y);

  // Trigger download
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png", 1)
  );
  if (!blob) throw new Error("Could not generate recap image");

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `money-docs-wrapped-${data.year}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
