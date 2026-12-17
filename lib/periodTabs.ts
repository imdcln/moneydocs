import { AppLanguage, trByLang } from "@/lib/i18n";

export type TimeRangeUnit = "DAY" | "WEEK" | "MONTH" | "QUARTER" | "YEAR";
export type ViewMode = "BY_DAY" | "BY_CATEGORY";

export interface PeriodTabOption {
  id: string;
  label: string;
  startDate?: Date;
  endDate?: Date;
  isFuture?: boolean;
}

export function generatePeriodTabs(unit: TimeRangeUnit, lang: AppLanguage = "en"): PeriodTabOption[] {
  const locale = lang === "id" ? "id-ID" : "en-US";
  const now = new Date();
  const tabs: PeriodTabOption[] = [];

  if (unit === "MONTH") {
    const curYear = now.getFullYear();
    const curMonth = now.getMonth();

    for (let offset = -4; offset <= -2; offset++) {
      const d = new Date(curYear, curMonth + offset, 1);
      const start = new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0);
      const end = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
      const monthName = d.toLocaleDateString(locale, { month: "long" });
      tabs.push({
        id: `offset_${offset}`,
        label: monthName.toUpperCase(),
        startDate: start,
        endDate: end,
      });
    }

    const lastMonthDate = new Date(curYear, curMonth - 1, 1);
    tabs.push({
      id: "offset_-1",
      label: trByLang(lang, "LAST MONTH", "BULAN LALU"),
      startDate: new Date(lastMonthDate.getFullYear(), lastMonthDate.getMonth(), 1, 0, 0, 0, 0),
      endDate: new Date(lastMonthDate.getFullYear(), lastMonthDate.getMonth() + 1, 0, 23, 59, 59, 999),
    });

    tabs.push({
      id: "offset_0",
      label: trByLang(lang, "THIS MONTH", "BULAN INI"),
      startDate: new Date(curYear, curMonth, 1, 0, 0, 0, 0),
      endDate: new Date(curYear, curMonth + 1, 0, 23, 59, 59, 999),
    });

    tabs.push({
      id: "offset_1",
      label: trByLang(lang, "FUTURE", "MENDATANG"),
      isFuture: true,
      startDate: new Date(curYear, curMonth + 1, 1, 0, 0, 0, 0),
    });
  } else if (unit === "WEEK") {
    const dayOfWeek = (now.getDay() + 6) % 7;
    const thisMonday = new Date(now);
    thisMonday.setDate(now.getDate() - dayOfWeek);
    thisMonday.setHours(0, 0, 0, 0);

    for (let offset = -4; offset <= -2; offset++) {
      const mon = new Date(thisMonday);
      mon.setDate(thisMonday.getDate() + offset * 7);
      const sun = new Date(mon);
      sun.setDate(mon.getDate() + 6);
      sun.setHours(23, 59, 59, 999);
      const lbl = `${mon.getDate()} ${mon.toLocaleDateString(locale, { month: "short" })} - ${sun.getDate()} ${sun.toLocaleDateString(locale, { month: "short" })}`;
      tabs.push({
        id: `offset_${offset}`,
        label: lbl.toUpperCase(),
        startDate: mon,
        endDate: sun,
      });
    }

    const lastMon = new Date(thisMonday);
    lastMon.setDate(thisMonday.getDate() - 7);
    const lastSun = new Date(lastMon);
    lastSun.setDate(lastMon.getDate() + 6);
    lastSun.setHours(23, 59, 59, 999);
    tabs.push({
      id: "offset_-1",
      label: trByLang(lang, "LAST WEEK", "MINGGU LALU"),
      startDate: lastMon,
      endDate: lastSun,
    });

    const thisSun = new Date(thisMonday);
    thisSun.setDate(thisMonday.getDate() + 6);
    thisSun.setHours(23, 59, 59, 999);
    tabs.push({
      id: "offset_0",
      label: trByLang(lang, "THIS WEEK", "MINGGU INI"),
      startDate: thisMonday,
      endDate: thisSun,
    });

    const nextMon = new Date(thisMonday);
    nextMon.setDate(thisMonday.getDate() + 7);
    tabs.push({
      id: "offset_1",
      label: trByLang(lang, "FUTURE", "MENDATANG"),
      isFuture: true,
      startDate: nextMon,
    });
  } else if (unit === "DAY") {
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

    for (let offset = -4; offset <= -2; offset++) {
      const d = new Date(todayStart);
      d.setDate(todayStart.getDate() + offset);
      const end = new Date(d);
      end.setHours(23, 59, 59, 999);
      const lbl = d.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });
      tabs.push({
        id: `offset_${offset}`,
        label: lbl.toUpperCase(),
        startDate: d,
        endDate: end,
      });
    }

    const yest = new Date(todayStart);
    yest.setDate(todayStart.getDate() - 1);
    const yestEnd = new Date(yest);
    yestEnd.setHours(23, 59, 59, 999);
    tabs.push({
      id: "offset_-1",
      label: trByLang(lang, "YESTERDAY", "KEMARIN"),
      startDate: yest,
      endDate: yestEnd,
    });

    const todayEnd = new Date(todayStart);
    todayEnd.setHours(23, 59, 59, 999);
    tabs.push({
      id: "offset_0",
      label: trByLang(lang, "TODAY", "HARI INI"),
      startDate: todayStart,
      endDate: todayEnd,
    });

    const tmrw = new Date(todayStart);
    tmrw.setDate(todayStart.getDate() + 1);
    tabs.push({
      id: "offset_1",
      label: trByLang(lang, "FUTURE", "MENDATANG"),
      isFuture: true,
      startDate: tmrw,
    });
  } else if (unit === "QUARTER") {
    const curYear = now.getFullYear();
    const curQuarter = Math.floor(now.getMonth() / 3);

    for (let offset = -4; offset <= -2; offset++) {
      const totalQ = curYear * 4 + curQuarter + offset;
      const y = Math.floor(totalQ / 4);
      const q = ((totalQ % 4) + 4) % 4;
      const start = new Date(y, q * 3, 1, 0, 0, 0, 0);
      const end = new Date(y, (q + 1) * 3, 0, 23, 59, 59, 999);
      tabs.push({
        id: `offset_${offset}`,
        label: `Q${q + 1} ${y}`,
        startDate: start,
        endDate: end,
      });
    }

    const totalQ1 = curYear * 4 + curQuarter - 1;
    const y1 = Math.floor(totalQ1 / 4);
    const q1 = ((totalQ1 % 4) + 4) % 4;
    tabs.push({
      id: "offset_-1",
      label: trByLang(lang, "LAST QUARTER", "KUARTAL LALU"),
      startDate: new Date(y1, q1 * 3, 1, 0, 0, 0, 0),
      endDate: new Date(y1, (q1 + 1) * 3, 0, 23, 59, 59, 999),
    });

    tabs.push({
      id: "offset_0",
      label: trByLang(lang, "THIS QUARTER", "KUARTAL INI"),
      startDate: new Date(curYear, curQuarter * 3, 1, 0, 0, 0, 0),
      endDate: new Date(curYear, (curQuarter + 1) * 3, 0, 23, 59, 59, 999),
    });

    const totalQFuture = curYear * 4 + curQuarter + 1;
    const yF = Math.floor(totalQFuture / 4);
    const qF = ((totalQFuture % 4) + 4) % 4;
    tabs.push({
      id: "offset_1",
      label: trByLang(lang, "FUTURE", "MENDATANG"),
      isFuture: true,
      startDate: new Date(yF, qF * 3, 1, 0, 0, 0, 0),
    });
  } else if (unit === "YEAR") {
    const curYear = now.getFullYear();

    for (let offset = -4; offset <= -2; offset++) {
      const y = curYear + offset;
      tabs.push({
        id: `offset_${offset}`,
        label: String(y),
        startDate: new Date(y, 0, 1, 0, 0, 0, 0),
        endDate: new Date(y, 11, 31, 23, 59, 59, 999),
      });
    }

    const y1 = curYear - 1;
    tabs.push({
      id: "offset_-1",
      label: trByLang(lang, "LAST YEAR", "TAHUN LALU"),
      startDate: new Date(y1, 0, 1, 0, 0, 0, 0),
      endDate: new Date(y1, 11, 31, 23, 59, 59, 999),
    });

    tabs.push({
      id: "offset_0",
      label: trByLang(lang, "THIS YEAR", "TAHUN INI"),
      startDate: new Date(curYear, 0, 1, 0, 0, 0, 0),
      endDate: new Date(curYear, 11, 31, 23, 59, 59, 999),
    });

    tabs.push({
      id: "offset_1",
      label: trByLang(lang, "FUTURE", "MENDATANG"),
      isFuture: true,
      startDate: new Date(curYear + 1, 0, 1, 0, 0, 0, 0),
    });
  }

  return tabs;
}
