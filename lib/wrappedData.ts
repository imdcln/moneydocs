import {
  getParentCategory,
  isClaimableCategory,
  resolveCategoryHierarchy,
} from "@/lib/categories";
import { convertCurrency } from "@/lib/currency";

export interface WrappedTransactionInput {
  _id?: string;
  type: "EXPENSE" | "INCOME" | "DEBT" | "RECEIVABLE";
  title: string;
  amount: number;
  currency: string;
  category: string;
  subCategory?: string;
  date: string | Date;
  excludeFromReport?: boolean;
  debtRepaidAmount?: number;
  debtStatus?: "UNPAID" | "PARTIAL" | "PAID";
  description?: string;
}

export interface WrappedMonthActivity {
  monthIndex: number; // 0..11
  label: string;
  fullLabel: string;
  count: number;
  income: number;
  expense: number;
}

export interface WrappedCategoryStat {
  parentId: string;
  name: string;
  iconName: string;
  color: string;
  bgColor: string;
  amount: number;
  percentage: number;
  count: number;
}

export interface WrappedMerchantStat {
  name: string;
  count: number;
  total: number;
}

export interface WrappedBiggestExpense {
  title: string;
  categoryId: string;
  categoryName: string;
  amount: number;
  dateLabel: string;
  monthLabel: string;
}

export interface WrappedDayStat {
  dayIndex: number; // 0=Sun..6=Sat
  shortName: string;
  fullName: string;
  totalSpend: number;
  activeDays: number;
  avgSpend: number;
  txCount: number;
}

export interface WrappedReceivablesSummary {
  lentTotal: number;
  lentRepaid: number;
  lentPending: number;
  lentCount: number;
  claimableTotal: number;
  claimableRepaid: number;
  claimablePending: number;
  claimableCount: number;
  totalVolume: number;
  totalPending: number;
  hasAny: boolean;
}

export interface WrappedPersona {
  id: string;
  title: string;
  tagline: string;
  badge: string;
  emoji: string;
  accentHex: string;
  gradientFrom: string;
  gradientTo: string;
}

export interface WrappedData {
  year: number;
  currency: string;
  isDemo: boolean;
  totalTransactions: number;
  activeMonthsCount: number;
  monthlyActivity: WrappedMonthActivity[];
  mostActiveMonth: WrappedMonthActivity | null;
  totalIncome: number;
  totalExpenses: number;
  netSurplus: number;
  savingsRate: number;
  topCategories: WrappedCategoryStat[];
  expenseCategoryCount: number;
  mostFrequentMerchant: WrappedMerchantStat | null;
  biggestExpense: WrappedBiggestExpense | null;
  dayOfWeekAverages: WrappedDayStat[]; // Ordered Mon..Sun for natural reading
  highestAvgSpendDay: WrappedDayStat | null;
  receivables: WrappedReceivablesSummary;
  persona: WrappedPersona;
}

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const MONTH_FULL = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const DAY_FULL = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

const EXCLUDED_ADJUSTMENT_CATEGORIES = new Set([
  "adjust_balance",
  "adjust_balance_income",
]);

function normalizeMerchantKey(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[#\d]+$/g, "")
    .trim();
}

function formatShortDate(d: Date): string {
  return `${MONTH_SHORT[d.getMonth()]} ${d.getDate()}`;
}

function resolvePersona(params: {
  totalTransactions: number;
  totalIncome: number;
  totalExpenses: number;
  netSurplus: number;
  savingsRate: number;
  topCategories: WrappedCategoryStat[];
  highestAvgSpendDay: WrappedDayStat | null;
  receivables: WrappedReceivablesSummary;
}): WrappedPersona {
  const {
    totalTransactions,
    totalIncome,
    totalExpenses,
    netSurplus,
    savingsRate,
    topCategories,
    highestAvgSpendDay,
    receivables,
  } = params;

  if (totalTransactions === 0) {
    return {
      id: "blank_canvas",
      title: "The Blank Canvas",
      tagline: "Quiet ledger this year. Every great money story starts with entry #1.",
      badge: "FRESH START",
      emoji: "✨",
      accentHex: "#10b981",
      gradientFrom: "#10b981",
      gradientTo: "#06b6d4",
    };
  }

  const topCat = topCategories[0];
  const isWeekendPeak =
    highestAvgSpendDay !== null &&
    (highestAvgSpendDay.dayIndex === 0 ||
      highestAvgSpendDay.dayIndex === 5 ||
      highestAvgSpendDay.dayIndex === 6);

  if (savingsRate >= 40 && netSurplus > 0 && totalIncome > 0) {
    return {
      id: "stealth_architect",
      title: "The Stealth Architect",
      tagline: "Calm inflows, sharp discipline, and a surplus that builds itself.",
      badge: "TOP SAVER",
      emoji: "🏛️",
      accentHex: "#10b981",
      gradientFrom: "#10b981",
      gradientTo: "#14b8a6",
    };
  }

  if (receivables.hasAny && totalExpenses > 0 && receivables.totalVolume / totalExpenses >= 0.14) {
    return {
      id: "generous_banker",
      title: "The Generous Banker",
      tagline: "You spotted friends, kept tabs tidy, and never lost track of a claim.",
      badge: "LENDING MVP",
      emoji: "🤝",
      accentHex: "#06b6d4",
      gradientFrom: "#06b6d4",
      gradientTo: "#3b82f6",
    };
  }

  if (topCat?.parentId === "food_beverage" && topCat.percentage >= 28 && savingsRate >= 15) {
    return {
      id: "culinary_strategist",
      title: "The Culinary Strategist",
      tagline: "Great meals, iced drinks, and somehow still keeping the savings line green.",
      badge: "FOODIE ENERGY",
      emoji: "🧋",
      accentHex: "#38bdf8",
      gradientFrom: "#0ea5e9",
      gradientTo: "#10b981",
    };
  }

  if (savingsRate >= 22 && netSurplus > 0) {
    return {
      id: "balanced_navigator",
      title: "The Balanced Navigator",
      tagline: "Enjoyed the year in full color without drifting off your financial map.",
      badge: "STEADY PACE",
      emoji: "🧭",
      accentHex: "#10b981",
      gradientFrom: "#10b981",
      gradientTo: "#6366f1",
    };
  }

  if (topCat?.parentId === "entertainment" || topCat?.parentId === "shopping") {
    return {
      id: "main_character",
      title: "The Main Character",
      tagline: "Experiences first, sharp tastes second, receipts logged like a pro.",
      badge: "BOLD SPENDER",
      emoji: "🎟️",
      accentHex: "#ec4899",
      gradientFrom: "#ec4899",
      gradientTo: "#8b5cf6",
    };
  }

  if (isWeekendPeak) {
    return {
      id: "weekend_headliner",
      title: "The Weekend Headliner",
      tagline: "Focused all week, then turned Friday through Sunday into prime time.",
      badge: "WEEKEND PEAK",
      emoji: "⚡",
      accentHex: "#f59e0b",
      gradientFrom: "#f59e0b",
      gradientTo: "#f43f5e",
    };
  }

  if (topCat?.parentId === "food_beverage") {
    return {
      id: "boba_connoisseur",
      title: "The Boba & Bites Regular",
      tagline: "Keeping local cafes thriving one well-documented tap at a time.",
      badge: "CAFE ICON",
      emoji: "☕",
      accentHex: "#38bdf8",
      gradientFrom: "#38bdf8",
      gradientTo: "#8b5cf6",
    };
  }

  return {
    id: "plot_twist_optimizer",
    title: "The Ledger Optimizer",
    tagline: "Every receipt accounted for, turning raw transactions into clear foresight.",
    badge: "DATA DRIVEN",
    emoji: "📊",
    accentHex: "#8b5cf6",
    gradientFrom: "#8b5cf6",
    gradientTo: "#10b981",
  };
}

export function aggregateWrappedData(
  transactions: WrappedTransactionInput[],
  options: {
    year: number;
    currency: string;
    rates?: Record<string, number>;
    isDemo?: boolean;
  }
): WrappedData {
  const { year, currency, rates = {}, isDemo = false } = options;
  const targetCurrency = (currency === "NTD" ? "TWD" : currency || "TWD").toUpperCase();

  const monthlyActivity: WrappedMonthActivity[] = MONTH_SHORT.map((label, monthIndex) => ({
    monthIndex,
    label,
    fullLabel: MONTH_FULL[monthIndex],
    count: 0,
    income: 0,
    expense: 0,
  }));

  const dayBuckets = Array.from({ length: 7 }, (_, dayIndex) => ({
    dayIndex,
    shortName: DAY_SHORT[dayIndex],
    fullName: DAY_FULL[dayIndex],
    totalSpend: 0,
    activeDateKeys: new Set<string>(),
    txCount: 0,
  }));

  const categoryTotals = new Map<
    string,
    {
      parentId: string;
      name: string;
      iconName: string;
      color: string;
      bgColor: string;
      amount: number;
      count: number;
    }
  >();

  const merchantMap = new Map<
    string,
    {
      displayName: string;
      count: number;
      total: number;
    }
  >();

  let totalTransactions = 0;
  let totalIncome = 0;
  let totalExpenses = 0;
  let biggestExpense: WrappedBiggestExpense | null = null;
  let biggestExpenseAmount = 0;

  let lentTotal = 0;
  let lentRepaid = 0;
  let lentPending = 0;
  let lentCount = 0;
  let claimableTotal = 0;
  let claimableRepaid = 0;
  let claimablePending = 0;
  let claimableCount = 0;

  for (const tx of transactions) {
    if (tx.excludeFromReport) continue;
    const rawDate = tx.date instanceof Date ? tx.date : new Date(tx.date);
    if (isNaN(rawDate.getTime()) || rawDate.getFullYear() !== year) continue;

    const rawAmount = Number(tx.amount);
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) continue;

    const convertedAmount = convertCurrency(
      rawAmount,
      tx.currency || targetCurrency,
      targetCurrency,
      rates
    );

    const monthIdx = rawDate.getMonth();
    const dayIdx = rawDate.getDay();
    const monthBucket = monthlyActivity[monthIdx];
    const resolvedCat = resolveCategoryHierarchy(tx.category, tx.subCategory);
    const isAdjustment = EXCLUDED_ADJUSTMENT_CATEGORIES.has(resolvedCat.parentId);

    totalTransactions += 1;
    monthBucket.count += 1;

    if (tx.type === "INCOME") {
      if (!isAdjustment) {
        totalIncome += convertedAmount;
        monthBucket.income += convertedAmount;
      }
      continue;
    }

    if (tx.type === "RECEIVABLE") {
      const repaidRaw = Number(tx.debtRepaidAmount || 0);
      const repaidConverted = Math.min(
        convertedAmount,
        Math.max(
          0,
          convertCurrency(repaidRaw, tx.currency || targetCurrency, targetCurrency, rates)
        )
      );
      const pendingConverted =
        tx.debtStatus === "PAID" ? 0 : Math.max(0, convertedAmount - repaidConverted);

      if (isClaimableCategory(tx.category, tx.subCategory)) {
        claimableCount += 1;
        claimableTotal += convertedAmount;
        claimableRepaid += tx.debtStatus === "PAID" ? convertedAmount : repaidConverted;
        claimablePending += pendingConverted;
      } else {
        lentCount += 1;
        lentTotal += convertedAmount;
        lentRepaid += tx.debtStatus === "PAID" ? convertedAmount : repaidConverted;
        lentPending += pendingConverted;
      }
      continue;
    }

    if (tx.type === "EXPENSE") {
      if (isAdjustment) continue;

      totalExpenses += convertedAmount;
      monthBucket.expense += convertedAmount;

      // Category breakdown (Parent level)
      const parentMeta = getParentCategory(resolvedCat.parentId);
      const existingCat = categoryTotals.get(resolvedCat.parentId);
      if (existingCat) {
        existingCat.amount += convertedAmount;
        existingCat.count += 1;
      } else {
        categoryTotals.set(resolvedCat.parentId, {
          parentId: resolvedCat.parentId,
          name: parentMeta?.name ?? resolvedCat.parentName,
          iconName: parentMeta?.iconName ?? "Package",
          color: parentMeta?.color ?? "#38bdf8",
          bgColor: parentMeta?.bgColor ?? "#0c2b42",
          amount: convertedAmount,
          count: 1,
        });
      }

      // Merchant grouping
      const cleanedTitle = (tx.title || "").trim();
      if (cleanedTitle) {
        const key = normalizeMerchantKey(cleanedTitle) || cleanedTitle.toLowerCase();
        const existingMerchant = merchantMap.get(key);
        if (existingMerchant) {
          existingMerchant.count += 1;
          existingMerchant.total += convertedAmount;
        } else {
          merchantMap.set(key, {
            displayName: cleanedTitle,
            count: 1,
            total: convertedAmount,
          });
        }
      }

      // Biggest single expense
      if (convertedAmount > biggestExpenseAmount) {
        biggestExpenseAmount = convertedAmount;
        biggestExpense = {
          title: cleanedTitle || "Unnamed expense",
          categoryId: resolvedCat.parentId,
          categoryName: parentMeta?.name ?? resolvedCat.parentName,
          amount: convertedAmount,
          dateLabel: formatShortDate(rawDate),
          monthLabel: MONTH_FULL[monthIdx],
        };
      }

      // Day-of-week average spend (average per active date of that weekday)
      const dateKey = `${year}-${monthIdx}-${rawDate.getDate()}`;
      const dayBucket = dayBuckets[dayIdx];
      dayBucket.totalSpend += convertedAmount;
      dayBucket.activeDateKeys.add(dateKey);
      dayBucket.txCount += 1;
    }
  }

  const roundVal = (n: number) => Math.round(n);

  const normalizedMonths = monthlyActivity.map((m) => ({
    ...m,
    income: roundVal(m.income),
    expense: roundVal(m.expense),
  }));

  const activeMonthsCount = normalizedMonths.filter((m) => m.count > 0).length;

  const mostActiveMonth =
    normalizedMonths.reduce<WrappedMonthActivity | null>((best, curr) => {
      if (curr.count === 0) return best;
      if (!best) return curr;
      if (curr.count > best.count) return curr;
      if (curr.count === best.count && curr.expense > best.expense) return curr;
      return best;
    }, null);

  const roundedIncome = roundVal(totalIncome);
  const roundedExpenses = roundVal(totalExpenses);
  const netSurplus = roundedIncome - roundedExpenses;
  const savingsRate =
    roundedIncome > 0
      ? Math.round(((roundedIncome - roundedExpenses) / roundedIncome) * 1000) / 10
      : 0;

  const topCategories: WrappedCategoryStat[] = Array.from(categoryTotals.values())
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 3)
    .map((c) => ({
      parentId: c.parentId,
      name: c.name,
      iconName: c.iconName,
      color: c.color,
      bgColor: c.bgColor,
      amount: roundVal(c.amount),
      percentage:
        totalExpenses > 0 ? Math.round((c.amount / totalExpenses) * 1000) / 10 : 0,
      count: c.count,
    }));

  const merchantList = Array.from(merchantMap.values());
  merchantList.sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return b.total - a.total;
  });

  const mostFrequentMerchant: WrappedMerchantStat | null =
    merchantList.length > 0
      ? {
          name: merchantList[0].displayName,
          count: merchantList[0].count,
          total: roundVal(merchantList[0].total),
        }
      : null;

  // Order Mon..Sun
  const dayOrder = [1, 2, 3, 4, 5, 6, 0];
  const dayOfWeekAverages: WrappedDayStat[] = dayOrder.map((idx) => {
    const b = dayBuckets[idx];
    const activeDays = b.activeDateKeys.size;
    return {
      dayIndex: b.dayIndex,
      shortName: b.shortName,
      fullName: b.fullName,
      totalSpend: roundVal(b.totalSpend),
      activeDays,
      avgSpend: activeDays > 0 ? roundVal(b.totalSpend / activeDays) : 0,
      txCount: b.txCount,
    };
  });

  const highestAvgSpendDay = dayOfWeekAverages.reduce<WrappedDayStat | null>(
    (best, curr) => {
      if (curr.activeDays === 0) return best;
      if (!best) return curr;
      if (curr.avgSpend > best.avgSpend) return curr;
      if (curr.avgSpend === best.avgSpend && curr.totalSpend > best.totalSpend) return curr;
      return best;
    },
    null
  );

  const receivables: WrappedReceivablesSummary = {
    lentTotal: roundVal(lentTotal),
    lentRepaid: roundVal(lentRepaid),
    lentPending: roundVal(lentPending),
    lentCount,
    claimableTotal: roundVal(claimableTotal),
    claimableRepaid: roundVal(claimableRepaid),
    claimablePending: roundVal(claimablePending),
    claimableCount,
    totalVolume: roundVal(lentTotal + claimableTotal),
    totalPending: roundVal(lentPending + claimablePending),
    hasAny: lentCount + claimableCount > 0,
  };

  const roundedBiggestExpense = biggestExpense
    ? {
        ...biggestExpense,
        amount: roundVal(biggestExpense.amount),
      }
    : null;

  const persona = resolvePersona({
    totalTransactions,
    totalIncome: roundedIncome,
    totalExpenses: roundedExpenses,
    netSurplus,
    savingsRate,
    topCategories,
    highestAvgSpendDay,
    receivables,
  });

  return {
    year,
    currency: targetCurrency,
    isDemo,
    totalTransactions,
    activeMonthsCount,
    monthlyActivity: normalizedMonths,
    mostActiveMonth,
    totalIncome: roundedIncome,
    totalExpenses: roundedExpenses,
    netSurplus,
    savingsRate,
    topCategories,
    expenseCategoryCount: categoryTotals.size,
    mostFrequentMerchant,
    biggestExpense: roundedBiggestExpense,
    dayOfWeekAverages,
    highestAvgSpendDay,
    receivables,
    persona,
  };
}

/**
 * Realistic Taiwan / NTD sample dataset for previewing Money Docs Wrapped.
 */
export function getDemoWrappedTransactions(year: number): WrappedTransactionInput[] {
  const mkDate = (month: number, day: number) =>
    new Date(year, month, day, 12, 0, 0).toISOString();

  const items: WrappedTransactionInput[] = [];

  // Monthly salary + rent + utilities across all 12 months
  for (let m = 0; m < 12; m++) {
    items.push({
      type: "INCOME",
      title: "Monthly Salary",
      amount: 58000,
      currency: "TWD",
      category: "salary",
      subCategory: "monthly_salary",
      date: mkDate(m, 5),
    });

    items.push({
      type: "EXPENSE",
      title: "Apartment Rent",
      amount: 14500,
      currency: "TWD",
      category: "housing",
      subCategory: "rent",
      date: mkDate(m, 6),
    });

    items.push({
      type: "EXPENSE",
      title: "Electricity & Internet",
      amount: 1650 + (m >= 5 && m <= 8 ? 650 : 0),
      currency: "TWD",
      category: "bills_utilities",
      subCategory: "electricity_bill",
      date: mkDate(m, 15),
    });

    // Frequent coffee stop: Louisa Coffee
    items.push({
      type: "EXPENSE",
      title: "Louisa Coffee",
      amount: 120,
      currency: "TWD",
      category: "food_beverage",
      subCategory: "drinks",
      date: mkDate(m, 3),
    });
    items.push({
      type: "EXPENSE",
      title: "Louisa Coffee",
      amount: 145,
      currency: "TWD",
      category: "food_beverage",
      subCategory: "drinks",
      date: mkDate(m, 18),
    });

    // Taipei MRT pass
    items.push({
      type: "EXPENSE",
      title: "TPASS MRT Commute",
      amount: 1200,
      currency: "TWD",
      category: "transportation",
      subCategory: "public_transit",
      date: mkDate(m, 2),
    });

    // Groceries
    items.push({
      type: "EXPENSE",
      title: "PX Mart Groceries",
      amount: 1850 + (m % 3) * 240,
      currency: "TWD",
      category: "food_beverage",
      subCategory: "groceries",
      date: mkDate(m, 12),
    });

    // Gym membership
    items.push({
      type: "EXPENSE",
      title: "World Gym Membership",
      amount: 1188,
      currency: "TWD",
      category: "health_medical",
      subCategory: "fitness",
      date: mkDate(m, 8),
    });
  }

  // Extra Louisa visits so it is unmistakably #1 merchant
  items.push(
    {
      type: "EXPENSE",
      title: "Louisa Coffee",
      amount: 160,
      currency: "TWD",
      category: "food_beverage",
      subCategory: "drinks",
      date: mkDate(9, 10),
    },
    {
      type: "EXPENSE",
      title: "Louisa Coffee",
      amount: 135,
      currency: "TWD",
      category: "food_beverage",
      subCategory: "drinks",
      date: mkDate(9, 24),
    }
  );

  // Freelance bonuses & year-end bonus
  items.push(
    {
      type: "INCOME",
      title: "Design Sprint Bonus",
      amount: 24000,
      currency: "TWD",
      category: "freelance",
      subCategory: "client_projects",
      date: mkDate(3, 22),
    },
    {
      type: "INCOME",
      title: "Side Project Retainer",
      amount: 18000,
      currency: "TWD",
      category: "freelance",
      subCategory: "client_projects",
      date: mkDate(7, 25),
    },
    {
      type: "INCOME",
      title: "Year-End Bonus",
      amount: 45000,
      currency: "TWD",
      category: "salary",
      subCategory: "bonus_commission",
      date: mkDate(11, 20),
    }
  );

  // Peak activity cluster in October (month index 9) + Saturday splurges
  const octExtras: Array<[number, string, number, string, string]> = [
    [4, "Din Tai Fung Dinner", 2180, "food_beverage", "all_food"],
    [7, "50嵐 Boba Tea", 75, "food_beverage", "drinks"],
    [11, "FamilyMart Bento", 135, "food_beverage", "all_food"],
    [14, "Uniqlo Autumn Knit", 2490, "shopping", "clothing"],
    [17, "Vieshow IMAX Ticket", 640, "entertainment", "movies_games"],
    [19, "Taiwan HSR Roundtrip", 2980, "transportation", "public_transit"],
    [22, "Raohe Night Market", 680, "food_beverage", "snacks"],
    [25, "PChome SSD Upgrade", 3690, "shopping", "electronics"],
    [28, "Eslite Books", 890, "education", "courses_books"],
    [30, "Sushi Express", 540, "food_beverage", "all_food"],
  ];
  for (const [day, title, amount, category, subCategory] of octExtras) {
    items.push({
      type: "EXPENSE",
      title,
      amount,
      currency: "TWD",
      category,
      subCategory,
      date: mkDate(9, day),
    });
  }

  // Standout single biggest expense + other highlights (mostly Saturdays for vivid weekday chart)
  items.push(
    {
      type: "EXPENSE",
      title: "Tokyo Flight & Hotel",
      amount: 28400,
      currency: "TWD",
      category: "entertainment",
      subCategory: "travel_vacation",
      date: new Date(year, 10, 14, 15, 0, 0).toISOString(), // Saturday in 2026
    },
    {
      type: "EXPENSE",
      title: "Shopee Desk Lamp",
      amount: 1480,
      currency: "TWD",
      category: "shopping",
      subCategory: "home_living",
      date: new Date(year, 1, 21, 16, 0, 0).toISOString(), // Saturday
    },
    {
      type: "EXPENSE",
      title: "Klook Hualien Day Trip",
      amount: 4250,
      currency: "TWD",
      category: "entertainment",
      subCategory: "travel_vacation",
      date: new Date(year, 4, 16, 11, 0, 0).toISOString(), // Saturday
    },
    {
      type: "EXPENSE",
      title: "Apple AirPods Upgrade",
      amount: 7490,
      currency: "TWD",
      category: "shopping",
      subCategory: "electronics",
      date: new Date(year, 6, 18, 14, 0, 0).toISOString(), // Saturday
    },
    {
      type: "EXPENSE",
      title: "Izakaya with Friends",
      amount: 3200,
      currency: "TWD",
      category: "food_beverage",
      subCategory: "all_food",
      date: new Date(year, 8, 12, 20, 0, 0).toISOString(), // Saturday
    },
    {
      type: "EXPENSE",
      title: "Momo Skincare Restock",
      amount: 2150,
      currency: "TWD",
      category: "shopping",
      subCategory: "beauty_care",
      date: new Date(year, 2, 14, 13, 0, 0).toISOString(), // Saturday
    },
    {
      type: "EXPENSE",
      title: "Concert Arena Ticket",
      amount: 4800,
      currency: "TWD",
      category: "entertainment",
      subCategory: "movies_games",
      date: new Date(year, 5, 20, 19, 0, 0).toISOString(), // Saturday
    },
    {
      type: "EXPENSE",
      title: "Dental Checkup",
      amount: 1650,
      currency: "TWD",
      category: "health_medical",
      subCategory: "doctor_clinic",
      date: new Date(year, 3, 9, 10, 0, 0).toISOString(),
    },
    {
      type: "EXPENSE",
      title: "Online TypeScript Course",
      amount: 2800,
      currency: "TWD",
      category: "education",
      subCategory: "courses_books",
      date: new Date(year, 1, 10, 10, 0, 0).toISOString(),
    },
    {
      type: "EXPENSE",
      title: "Birthday Gift for Mom",
      amount: 3500,
      currency: "TWD",
      category: "donation_gift",
      date: new Date(year, 4, 9, 18, 0, 0).toISOString(),
    }
  );

  // Receivables: Lent vs. Claimable
  items.push(
    {
      type: "RECEIVABLE",
      title: "Split Hotpot with Kevin",
      amount: 1850,
      currency: "TWD",
      category: "receivable",
      debtRepaidAmount: 1850,
      debtStatus: "PAID",
      date: mkDate(2, 19),
    },
    {
      type: "RECEIVABLE",
      title: "Concert Ticket for Mei",
      amount: 4800,
      currency: "TWD",
      category: "receivable",
      debtRepaidAmount: 2400,
      debtStatus: "PARTIAL",
      date: mkDate(5, 21),
    },
    {
      type: "RECEIVABLE",
      title: "Team Lunch Advance",
      amount: 3200,
      currency: "TWD",
      category: "receivable",
      debtRepaidAmount: 0,
      debtStatus: "UNPAID",
      date: mkDate(10, 4),
    },
    {
      type: "RECEIVABLE",
      title: "Work Travel Reimbursement",
      amount: 6500,
      currency: "TWD",
      category: "claimable",
      debtRepaidAmount: 6500,
      debtStatus: "PAID",
      date: mkDate(6, 29),
    },
    {
      type: "RECEIVABLE",
      title: "Credit Card Cashback Pending",
      amount: 2150,
      currency: "TWD",
      category: "claimable",
      debtRepaidAmount: 0,
      debtStatus: "UNPAID",
      date: mkDate(11, 15),
    }
  );

  return items;
}
