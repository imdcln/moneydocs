import { formatMoney, getCurrencyDisplayCode } from "@/lib/currency";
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
}): SavingsCoachReport {
  const { plan, period, evaluation, budgetComparison } = params;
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

  let badge = "On Track";
  let tone: SavingsCoachTone = "info";
  let headline = "";
  let dailyBrief = "";
  let recommendations: string[] = [];

  const dayLabel = `Day ${daysElapsed} of ${totalDays}`;

  switch (scenario) {
    case "NO_ACTIVITY": {
      badge = "Fresh Start";
      tone = "neutral";
      headline = "No income or expenses logged yet for this period.";
      dailyBrief = `By ${dayLabel}, your target pace is ${fmt(expectedSavedToday)} (${fmt(dailyTarget)}/day).`;
      recommendations = [
        `Aim to set aside ${fmt(dailyTarget)} per day to reach ${fmt(targetAmount)} smoothly.`,
        "Log your income and daily expenses so I can track your live surplus pace.",
        "Keep discretionary spending below your daily income to unlock savings early.",
      ];
      break;
    }

    case "EXCEEDED_TARGET": {
      const extra = roundVal(evaluation.availableSavings - targetAmount);
      badge = "Exceeded Goal!";
      tone = "success";
      headline = `Amazing! You've exceeded your ${fmt(targetAmount)} goal by ${fmt(extra)}.`;
      dailyBrief = `Today's target (${dayLabel}) was ${fmt(expectedSavedToday)}, and you've already reached ${fmt(evaluation.availableSavings)} in net surplus.`;
      recommendations = [
        "Transfer your completed goal to a dedicated savings wallet to lock it in.",
        "Consider allocating your extra surplus into high-priority goals or an emergency fund.",
        "Keep your current spending discipline for the remaining days to finish even stronger.",
      ];
      break;
    }

    case "TARGET_REACHED": {
      badge = "Goal Reached";
      tone = "success";
      headline = `Target hit! You've saved ${fmt(targetAmount)} for ${plan.name}.`;
      dailyBrief = `Your pace target for ${dayLabel} was ${fmt(expectedSavedToday)} — you're already at 100% of your period goal!`;
      recommendations = [
        "Use 'Transfer Goal to Wallet' to move your saved funds safely out of spending reach.",
        `With ${daysRemaining}d left, any extra surplus can roll into your priority allocations.`,
        "Review your next period's target—you may be ready to level it up slightly.",
      ];
      break;
    }

    case "ALMOST_TARGET": {
      badge = "Almost There";
      tone = "success";
      headline = `So close! You're at ${evaluation.planPercentComplete}% — just ${fmt(remainingToTarget)} away.`;
      dailyBrief = `By ${dayLabel}, you should've saved ${fmt(expectedSavedToday)}. You currently have ${fmt(planSavedAmount)} (${paceDiff >= 0 ? `${fmt(paceDiff)} ahead` : `${fmt(Math.abs(paceDiff))} behind`} pace).`;
      recommendations = [
        daysRemaining > 0
          ? `Save just ${fmt(neededDailyPace)}/day over the next ${daysRemaining}d to cross 100%.`
          : `You only need ${fmt(remainingToTarget)} more today to complete your target.`,
        "Hold off on non-essential purchases for a couple of days to lock in the win.",
        "Double-check small recurring expenses so nothing eats into your final stretch.",
      ];
      break;
    }

    case "WAY_HIGHER_INCOME": {
      badge = "Strong Surplus";
      tone = "success";
      headline = `Great cashflow! Income is well ahead of expenses (+${fmt(actualNetSurplus)}).`;
      dailyBrief = `By ${dayLabel}, you should've saved ${fmt(expectedSavedToday)}. You're at ${fmt(planSavedAmount)} (${paceDiff >= 0 ? `${fmt(paceDiff)} ahead` : `${fmt(Math.abs(paceDiff))} behind`} daily pace).`;
      recommendations = [
        daysRemaining > 0
          ? `At ${fmt(neededDailyPace)}/day for the remaining ${daysRemaining}d, you'll hit ${fmt(targetAmount)} comfortably.`
          : `You're in a strong position to finish your ${fmt(targetAmount)} target.`,
        "Avoid lifestyle creep—treat your surplus as already committed to your Savings Plan.",
        "Check your Allocations tab to see how your surplus is filling your priority goals.",
      ];
      break;
    }

    case "LITTLE_HIGHER_INCOME": {
      badge = paceDiff >= 0 ? "Steady Pace" : "Slightly Behind";
      tone = paceDiff >= 0 ? "info" : "warning";
      headline =
        paceDiff >= 0
          ? `You're in the green with ${fmt(actualNetSurplus)} net surplus.`
          : `Positive surplus (${fmt(actualNetSurplus)}), but slightly behind today's pace.`;
      dailyBrief = `By ${dayLabel}, you should've saved ${fmt(expectedSavedToday)}. You have ${fmt(planSavedAmount)} saved (${paceDiff >= 0 ? `${fmt(paceDiff)} ahead` : `${fmt(Math.abs(paceDiff))} behind`}).`;
      recommendations = [
        daysRemaining > 0
          ? `Target ${fmt(neededDailyPace)}/day over the next ${daysRemaining}d to reach ${fmt(targetAmount)}.`
          : `You need ${fmt(remainingToTarget)} more today to reach your goal.`,
        "Trim 1–2 small daily wants (coffee, delivery, impulse buys) to widen your margin.",
        budgetComparison.hasBudgets
          ? `Keep an eye on your ${fmt(budgetComparison.ongoingRemainingBudget)} remaining budget.`
          : "Setting a category budget can help protect your slim surplus.",
      ];
      break;
    }

    case "BELOW_THRESHOLD": {
      badge = "Below Trigger";
      tone = "warning";
      headline = `You have ${fmt(actualNetSurplus)} surplus, but need ${fmt(evaluation.amountToTrigger)} more to unlock savings.`;
      dailyBrief = `By ${dayLabel}, your target pace is ${fmt(expectedSavedToday)}. Plan progress stays at 0 ${displayCode} until your net surplus hits ${fmt(evaluation.surplusTriggerThreshold)}.`;
      recommendations = [
        `Focus on clearing the ${fmt(evaluation.amountToTrigger)} trigger gap first so your plan unlocks.`,
        daysRemaining > 0
          ? `After unlocking, aim for ${fmt(neededDailyPace)}/day across the remaining ${daysRemaining}d.`
          : "Pause non-essential spending today to push your surplus past the trigger gate.",
        "Log any pending income or side earnings if you haven't recorded them yet.",
      ];
      break;
    }

    case "ABOUT_SAME_BREAK_EVEN": {
      badge = "Break-Even";
      tone = "warning";
      headline = "Expenses and income are nearly equal — net surplus is flat.";
      dailyBrief = `By ${dayLabel}, you should've saved ${fmt(expectedSavedToday)}, but your net surplus is ${fmt(Math.max(0, actualNetSurplus))}.`;
      recommendations = [
        `You're ${fmt(expectedSavedToday - Math.max(0, actualNetSurplus))} behind today's target pace. Cut one discretionary expense today to break out of break-even.`,
        daysRemaining > 0
          ? `You'll need ${fmt(neededDailyPace)}/day for the remaining ${daysRemaining}d to hit ${fmt(targetAmount)}.`
          : "Look for quick ways to trim today's variable spending.",
        "Review your top expense category this period and cap it for the rest of the cycle.",
      ];
      break;
    }

    case "LITTLE_HIGHER_EXPENSE": {
      const deficit = Math.abs(actualNetSurplus);
      badge = "Slight Deficit";
      tone = "warning";
      headline = `Expenses exceed income by ${fmt(deficit)} — savings are paused at 0 ${displayCode}.`;
      dailyBrief = `By ${dayLabel}, you should've saved ${fmt(expectedSavedToday)}. Right now you need ${fmt(deficit)} just to get back to break-even.`;
      recommendations = [
        "Switch to a 'no-spend' day or two on non-essentials to erase the small deficit.",
        daysRemaining > 0
          ? `Once back to 0, you'll need ${fmt(neededDailyPace)}/day over ${daysRemaining}d to hit your goal.`
          : "Avoid any new variable expenses before the period closes.",
        budgetComparison.hasBudgets
          ? `Your remaining budget is ${fmt(budgetComparison.ongoingRemainingBudget)} — stick strictly to essentials.`
          : "Create a quick spending limit for food & leisure to stop the leak.",
      ];
      break;
    }

    case "WAY_OFF_EXPENSE": {
      const deficit = Math.abs(actualNetSurplus);
      badge = "Expenses Ahead";
      tone = "warning";
      headline = `Expenses currently exceed income by ${fmt(deficit)} — unmoved savings are paused at 0 ${displayCode}.`;
      dailyBrief = `By ${dayLabel}, your target pace was ${fmt(expectedSavedToday)}. With expenses at ${fmt(expenses)} vs income ${fmt(income)}, unmoved savings reset to 0 ${displayCode} until net cashflow turns positive.`;
      recommendations = [
        "Pause non-essential spending for a few days so your net cashflow can recover.",
        `Review your recent transactions to see what drove the ${fmt(deficit)} gap.`,
        daysRemaining > 0
          ? `With ${daysRemaining}d remaining, even small expense reductions help rebuild your surplus (${fmt(neededDailyPace)}/day needed).`
          : "Use this period's insights to set a comfortable budget for the next cycle.",
      ];
      break;
    }
  }

  // Interactive preset chat replies
  const presetReplies: SavingsCoachPresetReply[] = [
    {
      id: "today",
      label: "Should've saved today?",
      question: "How much should I have saved by today?",
      answer: `On ${dayLabel} of your ${period.label} plan, your linear pace target is ${fmt(expectedSavedToday)} (${fmt(dailyTarget)}/day). You currently have ${fmt(planSavedAmount)} counted toward your goal (${paceDiff >= 0 ? `${fmt(paceDiff)} ahead of pace` : `${fmt(Math.abs(paceDiff))} behind pace`}).`,
      tips: [
        daysRemaining > 0
          ? `Remaining days: ${daysRemaining}d • Needed pace: ${fmt(neededDailyPace)}/day`
          : "This is the final day of your current savings period.",
      ],
    },
    {
      id: "cashflow",
      label: "Income vs Expense",
      question: "How is my income vs expense looking?",
      answer:
        actualNetSurplus >= 0
          ? `Your cumulative income (${fmt(income)}) is ${fmt(actualNetSurplus)} higher than your expenses (${fmt(expenses)}). ${evaluation.isTriggered ? "Your surplus trigger gate is unlocked!" : `You still need ${fmt(evaluation.amountToTrigger)} more surplus to unlock the trigger gate.`}`
          : `Your expenses (${fmt(expenses)}) currently exceed your income (${fmt(income)}) by ${fmt(Math.abs(actualNetSurplus))}. Until income catches up, your Savings Plan stays at 0 ${displayCode}.`,
    },
    {
      id: "action",
      label: "What should I do?",
      question: "What do you recommend right now?",
      answer: recommendations[0] || headline,
      tips: recommendations.slice(1),
    },
    {
      id: "budget",
      label: "Budget impact",
      question: "How do my budgets affect this plan?",
      answer: budgetComparison.hasBudgets
        ? `You started with ${fmt(budgetComparison.startingBudget)} across ${budgetComparison.budgetCount} budget(s) and have ${fmt(budgetComparison.ongoingRemainingBudget)} left for the next ${budgetComparison.daysRemaining}d. Staying under your remaining budget directly protects your net surplus.`
        : "You don't have an active budget for this period yet. Setting a monthly or weekly budget helps cap expenses so your net surplus grows predictably.",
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
