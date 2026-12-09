import ExcelJS from "exceljs";
import {
  CURRENCY_INFO,
  SupportedCurrency,
  convertCurrency,
  getCurrencyDisplayCode,
} from "@/lib/currency";
import { getCategoryDisplayName, isLoanCategory, isClaimableCategory } from "@/lib/categories";

export interface ExportTransactionRow {
  _id: string;
  date: Date;
  type: "EXPENSE" | "INCOME" | "DEBT" | "RECEIVABLE";
  title: string;
  category: string;
  subCategory?: string;
  categoryDisplay: string;
  walletName: string;
  amount: number;
  currency: string;
  convertedAmount: number;
  targetCurrency: string;
  description?: string;
  debtRepaidAmount?: number;
  debtPayments?: Array<{ amount: number; currency?: string }>;
}

export interface ExportSummary {
  count: number;
  inflow: number;
  outflow: number;
  net: number;
  currency: string;
  isMixedCurrencyWithoutConversion: boolean;
}

export interface ExportWorkbookMeta {
  walletLabel: string;
  dateRangeLabel: string;
  typeFilterLabel: string;
  categoryFilterLabel: string;
  convertToTarget: boolean;
  targetCurrency: string;
  generatedAt: Date;
  summary: ExportSummary;
}

export function getCurrencyNumFmt(currencyCode: string): string {
  const norm = (currencyCode === "NTD" ? "TWD" : currencyCode || "IDR").toUpperCase();
  const decimals = CURRENCY_INFO[norm as SupportedCurrency]?.decimals ?? 2;
  return decimals === 0 ? "#,##0" : "#,##0.00";
}

export function computeTransactionCashflowContribution(
  tx: {
    type: "EXPENSE" | "INCOME" | "DEBT" | "RECEIVABLE";
    amount: number;
    currency: string;
    category: string;
    subCategory?: string;
    debtRepaidAmount?: number;
    debtPayments?: Array<{ amount: number; currency?: string }>;
  },
  targetCurrency: string,
  rates: Record<string, number>
): { inflow: number; outflow: number } {
  const safeAmount = Number(tx.amount) || 0;
  const txCurrency = tx.currency || targetCurrency;
  const toTarget = (amt: number, fromCurr: string) => {
    if (!amt || isNaN(amt)) return 0;
    return convertCurrency(amt, fromCurr, targetCurrency, rates);
  };

  if (tx.type === "INCOME") {
    return { inflow: toTarget(safeAmount, txCurrency), outflow: 0 };
  }
  if (tx.type === "EXPENSE") {
    return { inflow: 0, outflow: toTarget(safeAmount, txCurrency) };
  }
  if (tx.type === "RECEIVABLE") {
    const isClaimable = isClaimableCategory(tx.category, tx.subCategory);
    let inf = 0;
    const out = isClaimable ? 0 : toTarget(safeAmount, txCurrency);
    if (tx.debtPayments && tx.debtPayments.length > 0) {
      for (const p of tx.debtPayments) {
        inf += toTarget(Number(p.amount) || 0, p.currency || txCurrency);
      }
    } else if ((Number(tx.debtRepaidAmount) || 0) > 0) {
      inf += toTarget(Number(tx.debtRepaidAmount) || 0, txCurrency);
    }
    return { inflow: inf, outflow: out };
  }

  // DEBT
  const isLoan = isLoanCategory(tx.category, tx.subCategory);
  let inf = 0;
  let out = 0;
  if (isLoan) {
    inf += toTarget(safeAmount, txCurrency);
  }
  if (tx.debtPayments && tx.debtPayments.length > 0) {
    for (const p of tx.debtPayments) {
      out += toTarget(Number(p.amount) || 0, p.currency || txCurrency);
    }
  } else if (!isLoan && (Number(tx.debtRepaidAmount) || 0) > 0) {
    out += toTarget(Number(tx.debtRepaidAmount) || 0, txCurrency);
  }
  return { inflow: inf, outflow: out };
}

export async function buildTransactionsExcelBuffer(
  rows: ExportTransactionRow[],
  meta: ExportWorkbookMeta
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Money Docs";
  workbook.created = meta.generatedAt;
  workbook.modified = meta.generatedAt;

  const sheet = workbook.addWorksheet("Transactions", {
    views: [{ state: "frozen", ySplit: 6 }],
  });

  const showConvertedCol = meta.convertToTarget;
  const totalCols = showConvertedCol ? 9 : 8;
  const lastColLetter = String.fromCharCode(64 + totalCols); // H or I

  // ── 1. Title Banner (Row 1) ────────────────────────────────────────────────
  sheet.mergeCells(`A1:${lastColLetter}1`);
  const titleCell = sheet.getCell("A1");
  titleCell.value = "Money Docs — Transactions Export";
  titleCell.font = { name: "Calibri", size: 15, bold: true, color: { argb: "FFFFFFFF" } };
  titleCell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF0F172A" },
  };
  titleCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  sheet.getRow(1).height = 32;

  // ── 2. Metadata Block (Rows 2–4) ───────────────────────────────────────────
  const targetDisplayCurr = getCurrencyDisplayCode(meta.targetCurrency);
  const generatedStr = meta.generatedAt.toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

  const metaRows: Array<[string, string, string, string]> = [
    ["Wallet:", meta.walletLabel, "Date Range:", meta.dateRangeLabel],
    [
      "Currency:",
      meta.convertToTarget
        ? `Converted to ${targetDisplayCurr}`
        : meta.summary.isMixedCurrencyWithoutConversion
        ? `Original (Summary in ${targetDisplayCurr})`
        : targetDisplayCurr,
      "Generated:",
      generatedStr,
    ],
    [
      "Filters:",
      `${meta.typeFilterLabel} • ${meta.categoryFilterLabel}`,
      "Total Records:",
      String(meta.summary.count),
    ],
  ];

  metaRows.forEach((entry, idx) => {
    const rowNum = 2 + idx;
    const row = sheet.getRow(rowNum);
    row.height = 20;

    row.getCell(1).value = entry[0];
    row.getCell(1).font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF475569" } };
    row.getCell(2).value = entry[1];
    row.getCell(2).font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };

    row.getCell(4).value = entry[2];
    row.getCell(4).font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF475569" } };
    row.getCell(5).value = entry[3];
    row.getCell(5).font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };

    for (let c = 1; c <= totalCols; c++) {
      row.getCell(c).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFF8FAFC" },
      };
      row.getCell(c).alignment = { vertical: "middle" };
    }
  });

  // Row 5 spacer
  sheet.getRow(5).height = 10;

  // ── 3. Table Column Headers (Row 6) ────────────────────────────────────────
  const headers = showConvertedCol
    ? [
        "Date",
        "Type",
        "Title",
        "Category",
        "Wallet",
        "Original Amount",
        "Currency",
        `Converted (${targetDisplayCurr})`,
        "Notes",
      ]
    : [
        "Date",
        "Type",
        "Title",
        "Category",
        "Wallet",
        "Amount",
        "Currency",
        "Notes",
      ];

  const headerRow = sheet.getRow(6);
  headerRow.height = 26;
  headers.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = h;
    cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1E293B" },
    };
    const isAmountCol = h.includes("Amount") || h.startsWith("Converted");
    const isCenterCol = h === "Date" || h === "Type" || h === "Currency";
    cell.alignment = {
      vertical: "middle",
      horizontal: isAmountCol ? "right" : isCenterCol ? "center" : "left",
    };
    cell.border = {
      top: { style: "thin", color: { argb: "FF1E293B" } },
      bottom: { style: "medium", color: { argb: "FF10B981" } },
    };
  });

  // Track max column widths for auto-fit
  const colWidths = headers.map((h) => h.length + 4);

  // ── 4. Data Rows ───────────────────────────────────────────────────────────
  const targetNumFmt = getCurrencyNumFmt(meta.targetCurrency);

  rows.forEach((tx, index) => {
    const rowNum = 7 + index;
    const row = sheet.getRow(rowNum);
    row.height = 22;
    const isEven = index % 2 === 1;
    const bgArgb = isEven ? "FFF8FAFC" : "FFFFFFFF";

    const dateStr = tx.date.toLocaleDateString("en-CA"); // YYYY-MM-DD
    const origCurrDisplay = getCurrencyDisplayCode(tx.currency);
    const origNumFmt = getCurrencyNumFmt(tx.currency);
    const notes = tx.description || "";

    const values: Array<string | number> = showConvertedCol
      ? [
          dateStr,
          tx.type,
          tx.title,
          tx.categoryDisplay,
          tx.walletName,
          tx.amount,
          origCurrDisplay,
          tx.convertedAmount,
          notes,
        ]
      : [
          dateStr,
          tx.type,
          tx.title,
          tx.categoryDisplay,
          tx.walletName,
          tx.amount,
          origCurrDisplay,
          notes,
        ];

    values.forEach((val, colIdx) => {
      const cell = row.getCell(colIdx + 1);
      cell.value = val;
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: bgArgb },
      };
      cell.border = {
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
      };

      const headerName = headers[colIdx];
      if (headerName === "Date" || headerName === "Currency") {
        cell.alignment = { vertical: "middle", horizontal: "center" };
        cell.font = { name: "Calibri", size: 10, color: { argb: "FF334155" } };
      } else if (headerName === "Type") {
        cell.alignment = { vertical: "middle", horizontal: "center" };
        const typeColor =
          tx.type === "INCOME"
            ? "FF059669"
            : tx.type === "EXPENSE"
            ? "FFDC2626"
            : "FFD97706";
        cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: typeColor } };
      } else if (headerName === "Amount" || headerName === "Original Amount") {
        cell.alignment = { vertical: "middle", horizontal: "right" };
        cell.numFmt = origNumFmt;
        cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF0F172A" } };
      } else if (headerName.startsWith("Converted")) {
        cell.alignment = { vertical: "middle", horizontal: "right" };
        cell.numFmt = targetNumFmt;
        cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF0F172A" } };
      } else if (headerName === "Notes") {
        cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
        cell.font = { name: "Calibri", size: 10, color: { argb: "FF64748B" } };
      } else {
        cell.alignment = { vertical: "middle", horizontal: "left" };
        cell.font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
      }

      const len = String(val ?? "").length + 3;
      if (len > colWidths[colIdx]) {
        colWidths[colIdx] = len;
      }
    });
  });

  // ── 5. Summary / Totals Block ──────────────────────────────────────────────
  const summaryStartRow = 7 + rows.length + 1;
  const amountColIndex = showConvertedCol ? 8 : 6;
  const labelColIndex = amountColIndex - 1;

  const summaryItems: Array<{ label: string; value: number; color: string; isNet?: boolean }> = [
    {
      label: `Total Inflows (${targetDisplayCurr})`,
      value: meta.summary.inflow,
      color: "FF059669",
    },
    {
      label: `Total Outflows (${targetDisplayCurr})`,
      value: meta.summary.outflow,
      color: "FFDC2626",
    },
    {
      label: `Net Cashflow (${targetDisplayCurr})`,
      value: meta.summary.net,
      color: meta.summary.net >= 0 ? "FF059669" : "FFDC2626",
      isNet: true,
    },
  ];

  summaryItems.forEach((item, i) => {
    const r = sheet.getRow(summaryStartRow + i);
    r.height = item.isNet ? 24 : 20;

    const lblCell = r.getCell(labelColIndex);
    lblCell.value = item.label;
    lblCell.font = { name: "Calibri", size: item.isNet ? 11 : 10, bold: true, color: { argb: "FF1E293B" } };
    lblCell.alignment = { vertical: "middle", horizontal: "right" };

    const valCell = r.getCell(amountColIndex);
    valCell.value = item.value;
    valCell.numFmt = targetNumFmt;
    valCell.font = { name: "Calibri", size: item.isNet ? 11 : 10, bold: true, color: { argb: item.color } };
    valCell.alignment = { vertical: "middle", horizontal: "right" };

    if (item.isNet) {
      [labelColIndex, amountColIndex].forEach((col) => {
        const c = r.getCell(col);
        c.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF1F5F9" },
        };
        c.border = {
          top: { style: "thin", color: { argb: "FF94A3B8" } },
          bottom: { style: "double", color: { argb: "FF1E293B" } },
        };
      });
    }

    if (item.label.length + 3 > colWidths[labelColIndex - 1]) {
      colWidths[labelColIndex - 1] = item.label.length + 3;
    }
    const formattedValLen = String(Math.round(item.value)).length + 8;
    if (formattedValLen > colWidths[amountColIndex - 1]) {
      colWidths[amountColIndex - 1] = formattedValLen;
    }
  });

  // Apply generous column widths with sensible min/max bounds
  colWidths.forEach((w, idx) => {
    const minW = idx === 0 ? 13 : idx === 1 ? 11 : idx === 6 ? 11 : 14;
    const maxW = headers[idx] === "Notes" ? 42 : 34;
    sheet.getColumn(idx + 1).width = Math.min(Math.max(w, minW), maxW);
  });

  const arrayBuf = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuf);
}

export function formatExportCategory(category: string, subCategory?: string): string {
  return getCategoryDisplayName(category, subCategory);
}
