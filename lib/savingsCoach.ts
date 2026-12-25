import { formatMoney, getCurrencyDisplayCode } from "@/lib/currency";
import type { AppLanguage } from "@/lib/i18n";
import { getCurrencyDecimals } from "@/lib/savingsPlanUtils";
import type {
  BudgetComparisonData,
  SavingsPlanConfig,
  SavingsPlanPeriodInfo,
} from "@/components/admin/savings/SavingsPlanTypes";
import type { SavingsSurplusEvaluation } from "@/lib/savingsPlanUtils";

export type SavingsCoachScenario =
  | "NO_ACTIVITY"
  | "EXCEEDED_TARGET"
  | "TARGET_REACHED"
  | "ALMOST_TARGET"
  | "WAY_HIGHER_INCOME"
  | "LITTLE_HIGHER_INCOME"
  | "BELOW_THRESHOLD"
  | "ABOUT_SAME_BREAK_EVEN"
  | "LITTLE_HIGHER_EXPENSE"
  | "WAY_OFF_EXPENSE";

export type SavingsCoachTone = "danger" | "warning" | "neutral" | "info" | "success";

export interface SavingsCoachPresetReply {
  id: string;
  label: string;
  question: string;
  answer: string;
  tips?: string[];
}

export interface SavingsCoachReport {
  scenario: SavingsCoachScenario;
  badge: string;
  tone: SavingsCoachTone;
  headline: string;
  dailyBrief: string;
  recommendations: string[];
  paceMetrics: {
    totalDays: number;
    daysElapsed: number;
    daysRemaining: number;
    dailyTarget: number;
    expectedSavedToday: number;
    actualNetSurplus: number;
    planSavedAmount: number;
    paceDiff: number;
    neededDailyPace: number;
  };
  presetReplies: SavingsCoachPresetReply[];
}

export function buildSavingsCoachReport(params: {
  plan: SavingsPlanConfig;
  period: SavingsPlanPeriodInfo;
  evaluation: SavingsSurplusEvaluation;
  budgetComparison: BudgetComparisonData;
  language?: AppLanguage;
}): SavingsCoachReport {
  const { plan, period, evaluation, budgetComparison, language = "en" } = params;
  const isId = language === "id";
  const t = (en: string, id: string) => (isId ? id : en);
  const currency = plan.currency || "TWD";
  const displayCode = getCurrencyDisplayCode(currency);
  const decimals = getCurrencyDecimals(currency);
  const factor = Math.pow(10, decimals);
  const roundVal = (n: number) => Math.round(n * factor) / factor;
  const fmt = (n: number) => formatMoney(n, currency);

  const totalDays = Math.max(1, period.totalDays || 1);
  const daysRemaining = Math.max(0, period.daysRemaining || 0);
  const daysElapsed = Math.min(totalDays, Math.max(1, totalDays - daysRemaining));

  const targetAmount = Math.max(1, evaluation.targetAmount || plan.targetAmount || 1);
  const dailyTarget = roundVal(targetAmount / totalDays);
  const expectedSavedToday = roundVal(
    Math.min(targetAmount, (targetAmount * daysElapsed) / totalDays)
  );

  const income = evaluation.cumulativeIncome || 0;
  const expenses = evaluation.cumulativeExpenses || 0;
  const actualNetSurplus = roundVal(income - expenses);
  const planSavedAmount = evaluation.planSavedAmount || 0;
  const paceDiff = roundVal(actualNetSurplus - expectedSavedToday);

  const remainingToTarget = roundVal(
    Math.max(0, targetAmount - Math.max(0, evaluation.availableSavings))
  );
  const neededDailyPace =
    daysRemaining > 0 ? roundVal(remainingToTarget / daysRemaining) : remainingToTarget;

  // Determine scenario
  let scenario: SavingsCoachScenario;
  if (income === 0 && expenses === 0) {
    scenario = "NO_ACTIVITY";
  } else if (
    evaluation.isPlanTargetReached &&
    evaluation.availableSavings >= targetAmount * 1.15
  ) {
    scenario = "EXCEEDED_TARGET";
  } else if (evaluation.isPlanTargetReached) {
    scenario = "TARGET_REACHED";
  } else if (
    !evaluation.isPlanTargetReached &&
    evaluation.isTriggered &&
    evaluation.planPercentComplete >= 80
  ) {
    scenario = "ALMOST_TARGET";
  } else if (
    actualNetSurplus > 0 &&
    evaluation.isTriggered &&
    (income >= expenses * 1.5 || paceDiff >= dailyTarget * 2)
  ) {
    scenario = "WAY_HIGHER_INCOME";
  } else if (actualNetSurplus > 0 && !evaluation.isTriggered) {
    scenario = "BELOW_THRESHOLD";
  } else if (actualNetSurplus > 0 && evaluation.isTriggered) {
    scenario = "LITTLE_HIGHER_INCOME";
  } else if (
    income > 0 &&
    Math.abs(actualNetSurplus) <= Math.max(dailyTarget * 0.5, income * 0.05)
  ) {
    scenario = "ABOUT_SAME_BREAK_EVEN";
  } else if (actualNetSurplus < 0 && income > 0 && expenses <= income * 1.25) {
    scenario = "LITTLE_HIGHER_EXPENSE";
  } else {
    scenario = "WAY_OFF_EXPENSE";
  }

  const paceMetrics = {
    totalDays,
    daysElapsed,
    daysRemaining,
    dailyTarget,
    expectedSavedToday,
    actualNetSurplus,
    planSavedAmount,
    paceDiff,
    neededDailyPace,
  };

  let badge = t("On Track", "Sesuai Target");
  let tone: SavingsCoachTone = "info";
  let headline = "";
  let dailyBrief = "";
  let recommendations: string[] = [];

  const dayLabel = isId ? `Hari ${daysElapsed} dari ${totalDays}` : `Day ${daysElapsed} of ${totalDays}`;

  switch (scenario) {
    case "NO_ACTIVITY": {
      badge = t("Fresh Start", "Awal Baru");
      tone = "neutral";
      headline = t(
        "No income or expenses logged yet for this period.",
        "Belum ada pemasukan atau pengeluaran yang dicatat untuk periode ini."
      );
      dailyBrief = isId
        ? `Pada ${dayLabel}, target laju Anda adalah ${fmt(expectedSavedToday)} (${fmt(dailyTarget)}/hari).`
        : `By ${dayLabel}, your target pace is ${fmt(expectedSavedToday)} (${fmt(dailyTarget)}/day).`;
      recommendations = [
        isId
          ? `Usahakan menyisihkan ${fmt(dailyTarget)} per hari agar mencapai ${fmt(targetAmount)} dengan lancar.`
          : `Aim to set aside ${fmt(dailyTarget)} per day to reach ${fmt(targetAmount)} smoothly.`,
        t(
          "Log your income and daily expenses so I can track your live surplus pace.",
          "Catat pemasukan dan pengeluaran harian Anda agar saya dapat memantau laju surplus secara langsung."
        ),
        t(
          "Keep discretionary spending below your daily income to unlock savings early.",
          "Jaga pengeluaran non-esensial di bawah pemasukan harian untuk membuka tabungan lebih awal."
        ),
      ];
      break;
    }

    case "EXCEEDED_TARGET": {
      const extra = roundVal(evaluation.availableSavings - targetAmount);
      badge = t("Exceeded Goal!", "Melebihi Target!");
      tone = "success";
      headline = isId
        ? `Luar biasa! Anda melampaui target ${fmt(targetAmount)} sebesar ${fmt(extra)}.`
        : `Amazing! You've exceeded your ${fmt(targetAmount)} goal by ${fmt(extra)}.`;
      dailyBrief = isId
        ? `Target hari ini (${dayLabel}) adalah ${fmt(expectedSavedToday)}, dan Anda sudah mencapai surplus bersih ${fmt(evaluation.availableSavings)}.`
        : `Today's target (${dayLabel}) was ${fmt(expectedSavedToday)}, and you've already reached ${fmt(evaluation.availableSavings)} in net surplus.`;
      recommendations = [
        t(
          "Lock your completed goals in Claimables to keep them protected.",
          "Kunci target yang sudah selesai ke dalam Klaim agar dananya tetap terlindungi."
        ),
        t(
          "Consider allocating your extra surplus into high-priority goals or an emergency fund.",
          "Pertimbangkan mengalokasikan surplus ekstra ke target prioritas tinggi atau dana darurat."
        ),
        t(
          "Keep your current spending discipline for the remaining days to finish even stronger.",
          "Pertahankan disiplin pengeluaran Anda di sisa hari agar hasilnya makin maksimal."
        ),
      ];
      break;
    }

    case "TARGET_REACHED": {
      badge = t("Goal Reached", "Target Tercapai");
      tone = "success";
      headline = isId
        ? `Target tercapai! Anda telah menabung ${fmt(targetAmount)} untuk ${plan.name}.`
        : `Target hit! You've saved ${fmt(targetAmount)} for ${plan.name}.`;
      dailyBrief = isId
        ? `Target laju Anda untuk ${dayLabel} adalah ${fmt(expectedSavedToday)} — Anda sudah mencapai 100% target periode ini!`
        : `Your pace target for ${dayLabel} was ${fmt(expectedSavedToday)} — you're already at 100% of your period goal!`;
      recommendations = [
        t(
          "Use 'Lock to Claimables' on completed goals so they stay protected even if balance drops.",
          "Gunakan 'Kunci ke Klaim' pada target yang selesai agar tetap terlindungi meski saldo turun."
        ),
        isId
          ? `Dengan sisa ${daysRemaining} hari, surplus tambahan dapat masuk ke alokasi prioritas Anda.`
          : `With ${daysRemaining}d left, any extra surplus can roll into your priority allocations.`,
        t(
          "Review your next period's target—you may be ready to level it up slightly.",
          "Tinjau target periode berikutnya—Anda mungkin siap menaikkannya sedikit."
        ),
      ];
      break;
    }

    case "ALMOST_TARGET": {
      badge = t("Almost There", "Hampir Tercapai");
      tone = "success";
      headline = isId
        ? `Hampir selesai! Anda di ${evaluation.planPercentComplete}% — tinggal ${fmt(remainingToTarget)} lagi.`
        : `So close! You're at ${evaluation.planPercentComplete}% — just ${fmt(remainingToTarget)} away.`;
      dailyBrief = isId
        ? `Pada ${dayLabel}, seharusnya Anda sudah menabung ${fmt(expectedSavedToday)}. Saat ini Anda memiliki ${fmt(planSavedAmount)} (${paceDiff >= 0 ? `${fmt(paceDiff)} lebih cepat` : `${fmt(Math.abs(paceDiff))} tertinggal`}).`
        : `By ${dayLabel}, you should've saved ${fmt(expectedSavedToday)}. You currently have ${fmt(planSavedAmount)} (${paceDiff >= 0 ? `${fmt(paceDiff)} ahead` : `${fmt(Math.abs(paceDiff))} behind`} pace).`;
      recommendations = [
        daysRemaining > 0
          ? isId
            ? `Tabung ${fmt(neededDailyPace)}/hari selama ${daysRemaining} hari ke depan untuk mencapai 100%.`
            : `Save just ${fmt(neededDailyPace)}/day over the next ${daysRemaining}d to cross 100%.`
          : isId
          ? `Anda hanya butuh ${fmt(remainingToTarget)} lagi hari ini untuk menyelesaikan target.`
          : `You only need ${fmt(remainingToTarget)} more today to complete your target.`,
        t(
          "Hold off on non-essential purchases for a couple of days to lock in the win.",
          "Tunda pembelian non-esensial selama beberapa hari untuk mengamankan target."
        ),
        t(
          "Double-check small recurring expenses so nothing eats into your final stretch.",
          "Periksa kembali pengeluaran rutin kecil agar tidak menggerus tahap akhir Anda."
        ),
      ];
      break;
    }

    case "WAY_HIGHER_INCOME": {
      badge = t("Strong Surplus", "Surplus Kuat");
      tone = "success";
      headline = isId
        ? `Arus kas bagus! Pemasukan jauh melampaui pengeluaran (+${fmt(actualNetSurplus)}).`
        : `Great cashflow! Income is well ahead of expenses (+${fmt(actualNetSurplus)}).`;
      dailyBrief = isId
        ? `Pada ${dayLabel}, seharusnya Anda sudah menabung ${fmt(expectedSavedToday)}. Anda sudah di ${fmt(planSavedAmount)} (${paceDiff >= 0 ? `${fmt(paceDiff)} lebih cepat` : `${fmt(Math.abs(paceDiff))} tertinggal`} dari laju harian).`
        : `By ${dayLabel}, you should've saved ${fmt(expectedSavedToday)}. You're at ${fmt(planSavedAmount)} (${paceDiff >= 0 ? `${fmt(paceDiff)} ahead` : `${fmt(Math.abs(paceDiff))} behind`} daily pace).`;
      recommendations = [
        daysRemaining > 0
          ? isId
            ? `Dengan ${fmt(neededDailyPace)}/hari untuk sisa ${daysRemaining} hari, Anda akan mencapai ${fmt(targetAmount)} dengan nyaman.`
            : `At ${fmt(neededDailyPace)}/day for the remaining ${daysRemaining}d, you'll hit ${fmt(targetAmount)} comfortably.`
          : isId
          ? `Anda berada di posisi kuat untuk menyelesaikan target ${fmt(targetAmount)}.`
          : `You're in a strong position to finish your ${fmt(targetAmount)} target.`,
        t(
          "Avoid lifestyle creep—treat your surplus as already committed to your Savings Plan.",
          "Hindari kenaikan gaya hidup—anggap surplus Anda sudah dialokasikan untuk Rencana Tabungan."
        ),
        t(
          "Check your Allocations tab to see how your surplus is filling your priority goals.",
          "Periksa tab Target untuk melihat bagaimana surplus Anda mengisi target prioritas."
        ),
      ];
      break;
    }

    case "LITTLE_HIGHER_INCOME": {
      badge = paceDiff >= 0 ? t("Steady Pace", "Laju Stabil") : t("Slightly Behind", "Sedikit Tertinggal");
      tone = paceDiff >= 0 ? "info" : "warning";
      headline =
        paceDiff >= 0
          ? isId
            ? `Anda dalam kondisi aman dengan surplus bersih ${fmt(actualNetSurplus)}.`
            : `You're in the green with ${fmt(actualNetSurplus)} net surplus.`
          : isId
          ? `Surplus positif (${fmt(actualNetSurplus)}), namun sedikit tertinggal dari laju hari ini.`
          : `Positive surplus (${fmt(actualNetSurplus)}), but slightly behind today's pace.`;
      dailyBrief = isId
        ? `Pada ${dayLabel}, seharusnya Anda sudah menabung ${fmt(expectedSavedToday)}. Anda memiliki ${fmt(planSavedAmount)} tersimpan (${paceDiff >= 0 ? `${fmt(paceDiff)} lebih cepat` : `${fmt(Math.abs(paceDiff))} tertinggal`}).`
        : `By ${dayLabel}, you should've saved ${fmt(expectedSavedToday)}. You have ${fmt(planSavedAmount)} saved (${paceDiff >= 0 ? `${fmt(paceDiff)} ahead` : `${fmt(Math.abs(paceDiff))} behind`}).`;
      recommendations = [
        daysRemaining > 0
          ? isId
            ? `Targetkan ${fmt(neededDailyPace)}/hari selama ${daysRemaining} hari ke depan untuk mencapai ${fmt(targetAmount)}.`
            : `Target ${fmt(neededDailyPace)}/day over the next ${daysRemaining}d to reach ${fmt(targetAmount)}.`
          : isId
          ? `Anda butuh ${fmt(remainingToTarget)} lagi hari ini untuk mencapai target.`
          : `You need ${fmt(remainingToTarget)} more today to reach your goal.`,
        t(
          "Trim 1–2 small daily wants (coffee, delivery, impulse buys) to widen your margin.",
          "Kurangi 1–2 keinginan kecil harian (kopi, pesan antar, belanja impulsif) untuk memperlebar margin."
        ),
        budgetComparison.hasBudgets
          ? isId
            ? `Pantau sisa anggaran Anda sebesar ${fmt(budgetComparison.ongoingRemainingBudget)}.`
            : `Keep an eye on your ${fmt(budgetComparison.ongoingRemainingBudget)} remaining budget.`
          : t(
              "Setting a category budget can help protect your slim surplus.",
              "Mengatur anggaran kategori dapat membantu melindungi surplus tipis Anda."
            ),
      ];
      break;
    }

    case "BELOW_THRESHOLD": {
      badge = t("Below Trigger", "Di Bawah Batas");
      tone = "warning";
      headline = isId
        ? `Anda memiliki surplus ${fmt(actualNetSurplus)}, tetapi butuh ${fmt(evaluation.amountToTrigger)} lagi untuk membuka tabungan.`
        : `You have ${fmt(actualNetSurplus)} surplus, but need ${fmt(evaluation.amountToTrigger)} more to unlock savings.`;
      dailyBrief = isId
        ? `Pada ${dayLabel}, target laju Anda adalah ${fmt(expectedSavedToday)}. Progres rencana tetap di 0 ${displayCode} hingga surplus bersih mencapai ${fmt(evaluation.surplusTriggerThreshold)}.`
        : `By ${dayLabel}, your target pace is ${fmt(expectedSavedToday)}. Plan progress stays at 0 ${displayCode} until your net surplus hits ${fmt(evaluation.surplusTriggerThreshold)}.`;
      recommendations = [
        isId
          ? `Fokus tutup selisih batas ${fmt(evaluation.amountToTrigger)} terlebih dahulu agar rencana Anda terbuka.`
          : `Focus on clearing the ${fmt(evaluation.amountToTrigger)} trigger gap first so your plan unlocks.`,
        daysRemaining > 0
          ? isId
            ? `Setelah terbuka, targetkan ${fmt(neededDailyPace)}/hari di sisa ${daysRemaining} hari.`
            : `After unlocking, aim for ${fmt(neededDailyPace)}/day across the remaining ${daysRemaining}d.`
          : t(
              "Pause non-essential spending today to push your surplus past the trigger gate.",
              "Hentikan sementara pengeluaran non-esensial hari ini agar surplus melewati batas aman."
            ),
        t(
          "Log any pending income or side earnings if you haven't recorded them yet.",
          "Catat pemasukan tertunda atau penghasilan sampingan jika belum Anda masukkan."
        ),
      ];
      break;
    }

    case "ABOUT_SAME_BREAK_EVEN": {
      badge = t("Break-Even", "Impas");
      tone = "warning";
      headline = t(
        "Expenses and income are nearly equal — net surplus is flat.",
        "Pengeluaran dan pemasukan hampir sama — surplus bersih masih datar."
      );
      dailyBrief = isId
        ? `Pada ${dayLabel}, seharusnya Anda menabung ${fmt(expectedSavedToday)}, tetapi surplus bersih Anda ${fmt(Math.max(0, actualNetSurplus))}.`
        : `By ${dayLabel}, you should've saved ${fmt(expectedSavedToday)}, but your net surplus is ${fmt(Math.max(0, actualNetSurplus))}.`;
      recommendations = [
        isId
          ? `Anda tertinggal ${fmt(expectedSavedToday - Math.max(0, actualNetSurplus))} dari laju target hari ini. Pangkas satu pengeluaran non-esensial hari ini agar keluar dari titik impas.`
          : `You're ${fmt(expectedSavedToday - Math.max(0, actualNetSurplus))} behind today's target pace. Cut one discretionary expense today to break out of break-even.`,
        daysRemaining > 0
          ? isId
            ? `Anda butuh ${fmt(neededDailyPace)}/hari selama sisa ${daysRemaining} hari untuk mencapai ${fmt(targetAmount)}.`
            : `You'll need ${fmt(neededDailyPace)}/day for the remaining ${daysRemaining}d to hit ${fmt(targetAmount)}.`
          : t(
              "Look for quick ways to trim today's variable spending.",
              "Cari cara cepat untuk memangkas pengeluaran variabel hari ini."
            ),
        t(
          "Review your top expense category this period and cap it for the rest of the cycle.",
          "Tinjau kategori pengeluaran terbesar periode ini dan batasi untuk sisa siklus."
        ),
      ];
      break;
    }

    case "LITTLE_HIGHER_EXPENSE": {
      const deficit = Math.abs(actualNetSurplus);
      badge = t("Slight Deficit", "Defisit Tipis");
      tone = "warning";
      headline = isId
        ? `Pengeluaran melebihi pemasukan sebesar ${fmt(deficit)} — tabungan dijeda di 0 ${displayCode}.`
        : `Expenses exceed income by ${fmt(deficit)} — savings are paused at 0 ${displayCode}.`;
      dailyBrief = isId
        ? `Pada ${dayLabel}, seharusnya Anda menabung ${fmt(expectedSavedToday)}. Saat ini Anda butuh ${fmt(deficit)} untuk kembali impas.`
        : `By ${dayLabel}, you should've saved ${fmt(expectedSavedToday)}. Right now you need ${fmt(deficit)} just to get back to break-even.`;
      recommendations = [
        t(
          "Switch to a 'no-spend' day or two on non-essentials to erase the small deficit.",
          "Terapkan satu atau dua hari 'tanpa belanja' non-esensial untuk menutup defisit kecil."
        ),
        daysRemaining > 0
          ? isId
            ? `Setelah kembali ke 0, Anda butuh ${fmt(neededDailyPace)}/hari selama ${daysRemaining} hari untuk mencapai target.`
            : `Once back to 0, you'll need ${fmt(neededDailyPace)}/day over ${daysRemaining}d to hit your goal.`
          : t(
              "Avoid any new variable expenses before the period closes.",
              "Hindari pengeluaran variabel baru sebelum periode berakhir."
            ),
        budgetComparison.hasBudgets
          ? isId
            ? `Sisa anggaran Anda ${fmt(budgetComparison.ongoingRemainingBudget)} — patuhi kebutuhan pokok saja.`
            : `Your remaining budget is ${fmt(budgetComparison.ongoingRemainingBudget)} — stick strictly to essentials.`
          : t(
              "Create a quick spending limit for food & leisure to stop the leak.",
              "Buat batas pengeluaran cepat untuk makanan & hiburan guna menghentikan kebocoran."
            ),
      ];
      break;
    }

    case "WAY_OFF_EXPENSE": {
      const deficit = Math.abs(actualNetSurplus);
      badge = t("Expenses Ahead", "Pengeluaran Lebih Besar");
      tone = "warning";
      headline = isId
        ? `Pengeluaran saat ini melebihi pemasukan sebesar ${fmt(deficit)} — tabungan belum dipindah dijeda di 0 ${displayCode}.`
        : `Expenses currently exceed income by ${fmt(deficit)} — unmoved savings are paused at 0 ${displayCode}.`;
      dailyBrief = isId
        ? `Pada ${dayLabel}, laju target Anda adalah ${fmt(expectedSavedToday)}. Dengan pengeluaran ${fmt(expenses)} vs pemasukan ${fmt(income)}, tabungan direset ke 0 ${displayCode} hingga arus kas kembali positif.`
        : `By ${dayLabel}, your target pace was ${fmt(expectedSavedToday)}. With expenses at ${fmt(expenses)} vs income ${fmt(income)}, unmoved savings reset to 0 ${displayCode} until net cashflow turns positive.`;
      recommendations = [
        t(
          "Pause non-essential spending for a few days so your net cashflow can recover.",
          "Tunda pengeluaran non-esensial selama beberapa hari agar arus kas bersih Anda pulih."
        ),
        isId
          ? `Tinjau transaksi terbaru Anda untuk melihat penyebab selisih ${fmt(deficit)}.`
          : `Review your recent transactions to see what drove the ${fmt(deficit)} gap.`,
        daysRemaining > 0
          ? isId
            ? `Dengan sisa ${daysRemaining} hari, pengurangan pengeluaran kecil pun membantu membangun surplus (${fmt(neededDailyPace)}/hari dibutuhkan).`
            : `With ${daysRemaining}d remaining, even small expense reductions help rebuild your surplus (${fmt(neededDailyPace)}/day needed).`
          : t(
              "Use this period's insights to set a comfortable budget for the next cycle.",
              "Gunakan wawasan periode ini untuk menyusun anggaran yang nyaman di siklus berikutnya."
            ),
      ];
      break;
    }
  }

  // Interactive preset chat replies
  const presetReplies: SavingsCoachPresetReply[] = [
    {
      id: "today",
      label: t("Should've saved today?", "Target tabungan hari ini?"),
      question: t("How much should I have saved by today?", "Berapa yang seharusnya sudah saya tabung hari ini?"),
      answer: isId
        ? `Pada ${dayLabel} dari rencana ${period.label} Anda, target laju linear adalah ${fmt(expectedSavedToday)} (${fmt(dailyTarget)}/hari). Saat ini Anda memiliki ${fmt(planSavedAmount)} yang terhitung ke target (${paceDiff >= 0 ? `${fmt(paceDiff)} lebih cepat` : `${fmt(Math.abs(paceDiff))} tertinggal`}).`
        : `On ${dayLabel} of your ${period.label} plan, your linear pace target is ${fmt(expectedSavedToday)} (${fmt(dailyTarget)}/day). You currently have ${fmt(planSavedAmount)} counted toward your goal (${paceDiff >= 0 ? `${fmt(paceDiff)} ahead of pace` : `${fmt(Math.abs(paceDiff))} behind pace`}).`,
      tips: [
        daysRemaining > 0
          ? isId
            ? `Sisa hari: ${daysRemaining} hari • Laju dibutuhkan: ${fmt(neededDailyPace)}/hari`
            : `Remaining days: ${daysRemaining}d • Needed pace: ${fmt(neededDailyPace)}/day`
          : t(
              "This is the final day of your current savings period.",
              "Ini adalah hari terakhir periode tabungan Anda saat ini."
            ),
      ],
    },
    {
      id: "cashflow",
      label: t("Income vs Expense", "Pemasukan vs Pengeluaran"),
      question: t("How is my income vs expense looking?", "Bagaimana kondisi pemasukan vs pengeluaran saya?"),
      answer:
        actualNetSurplus >= 0
          ? isId
            ? `Total pemasukan Anda (${fmt(income)}) lebih tinggi ${fmt(actualNetSurplus)} dari pengeluaran (${fmt(expenses)}). ${evaluation.isTriggered ? "Batas pemicu tabungan Anda sudah terbuka!" : `Anda masih butuh surplus ${fmt(evaluation.amountToTrigger)} lagi untuk membuka batas pemicu.`}`
            : `Your cumulative income (${fmt(income)}) is ${fmt(actualNetSurplus)} higher than your expenses (${fmt(expenses)}). ${evaluation.isTriggered ? "Your surplus trigger gate is unlocked!" : `You still need ${fmt(evaluation.amountToTrigger)} more surplus to unlock the trigger gate.`}`
          : isId
          ? `Pengeluaran Anda (${fmt(expenses)}) saat ini melebihi pemasukan (${fmt(income)}) sebesar ${fmt(Math.abs(actualNetSurplus))}. Hingga pemasukan mengejar, Rencana Tabungan tetap di 0 ${displayCode}.`
          : `Your expenses (${fmt(expenses)}) currently exceed your income (${fmt(income)}) by ${fmt(Math.abs(actualNetSurplus))}. Until income catches up, your Savings Plan stays at 0 ${displayCode}.`,
    },
    {
      id: "action",
      label: t("What should I do?", "Apa yang harus dilakukan?"),
      question: t("What do you recommend right now?", "Apa saran Anda saat ini?"),
      answer: recommendations[0] || headline,
      tips: recommendations.slice(1),
    },
    {
      id: "budget",
      label: t("Budget impact", "Dampak anggaran"),
      question: t("How do my budgets affect this plan?", "Bagaimana anggaran memengaruhi rencana ini?"),
      answer: budgetComparison.hasBudgets
        ? isId
          ? `Anda memulai dengan ${fmt(budgetComparison.startingBudget)} di ${budgetComparison.budgetCount} anggaran dan memiliki sisa ${fmt(budgetComparison.ongoingRemainingBudget)} untuk ${budgetComparison.daysRemaining} hari ke depan. Tetap di bawah sisa anggaran langsung melindungi surplus bersih Anda.`
          : `You started with ${fmt(budgetComparison.startingBudget)} across ${budgetComparison.budgetCount} budget(s) and have ${fmt(budgetComparison.ongoingRemainingBudget)} left for the next ${budgetComparison.daysRemaining}d. Staying under your remaining budget directly protects your net surplus.`
        : t(
            "You don't have an active budget for this period yet. Setting a monthly or weekly budget helps cap expenses so your net surplus grows predictably.",
            "Anda belum memiliki anggaran aktif untuk periode ini. Mengatur anggaran bulanan atau mingguan membantu membatasi pengeluaran agar surplus tumbuh terukur."
          ),
    },
  ];

  return {
    scenario,
    badge,
    tone,
    headline,
    dailyBrief,
    recommendations,
    paceMetrics,
    presetReplies,
  };
}
