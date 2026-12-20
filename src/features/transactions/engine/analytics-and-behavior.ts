import {
  DETAILED_CATEGORY_LABELS,
  PAYMENT_MODE_LABELS,
} from "@/features/finance/constants";
import { formatINR, type Paise } from "@/features/finance/currency";
import { calculateSafeToSpend } from "@/features/finance/engine/safe-to-spend";
import type {
  DetailedTransactionCategory,
  FinancialLedgerState,
  PaymentMode,
  SpendingPurpose,
  Transaction,
} from "@/features/finance/types";
import { normalizeMerchantKey } from "./merchant-normalization";

export interface WorkspaceKpiSummary {
  totalIncomePaise: Paise;
  totalExpensesPaise: Paise;
  netCashFlowPaise: Paise;
  transactionCount: number;
  averageDailyExpenditurePaise: Paise;
  largestExpense: {
    id: string;
    merchant: string;
    amountPaise: Paise;
    dateIso: string;
  } | null;
  uncategorizedCount: number;
  flaggedCount: number;
}

export interface DailySpendPoint {
  dateIso: string;
  shortLabel: string;
  essentialPaise: Paise;
  discretionaryPaise: Paise;
  totalPaise: Paise;
}

export interface WeeklyPatternPoint {
  dayName: string;
  essentialPaise: Paise;
  discretionaryPaise: Paise;
  totalPaise: Paise;
  transactionCount: number;
}

export interface DetailedCategoryRollup {
  detailedCategory: DetailedTransactionCategory;
  label: string;
  amountPaise: Paise;
  sharePercent: number;
  count: number;
  primaryPurpose: SpendingPurpose;
}

export interface MerchantSpendRollup {
  normalizedMerchant: string;
  displayMerchant: string;
  amountPaise: Paise;
  count: number;
  detailedCategory: DetailedTransactionCategory;
}

export interface PaymentMethodRollup {
  paymentMode: PaymentMode;
  label: string;
  amountPaise: Paise;
  count: number;
  sharePercent: number;
}

export interface BankExpenseRollup {
  id: string;
  label: string;
  expensePaise: Paise;
  incomePaise: Paise;
  count: number;
}

export interface SmallExpenseAccumulationItem {
  categoryOrMerchant: string;
  occurrenceCount: number;
  averageTicketPaise: Paise;
  recordedMonthlyTotalPaise: Paise;
  projectedAnnualPaise: Paise;
  projectionAssumption: string;
}

export interface BehavioralSignal {
  id: string;
  kind:
    | "payday_overspending"
    | "frequent_small_expenses"
    | "unusual_category_increase"
    | "repeated_impulse_purchases"
    | "subscription_burden"
    | "high_discretionary_share"
    | "credit_dependency"
    | "cash_shortfall_or_low_savings";
  severity: "info" | "caution" | "high";
  title: string;
  explanation: string;
  recommendation: string;
  metricBadge: string;
}

export interface ExpenseAnalyticsReport {
  kpis: WorkspaceKpiSummary;
  dailyTrend: DailySpendPoint[];
  weeklyPatterns: WeeklyPatternPoint[];
  categoryBreakdown: DetailedCategoryRollup[];
  topMerchants: MerchantSpendRollup[];
  paymentMethods: PaymentMethodRollup[];
  bankBreakdown: BankExpenseRollup[];
  purposeSplit: {
    essentialPaise: Paise;
    discretionaryPaise: Paise;
    savingsAndInvestmentPaise: Paise;
    debtRepaymentPaise: Paise;
  };
  savingsRatePercent: number;
  recurringBurdenPercent: number;
  deterministicInsights: string[];
  smallExpenseAccumulations: SmallExpenseAccumulationItem[];
  behavioralSignals: BehavioralSignal[];
}

function getTxnDateIso(txn: Transaction): string {
  return txn.transactionDateIso ?? txn.timestampIso.slice(0, 10);
}

export function resolveDetailedCategory(
  txn: Transaction
): DetailedTransactionCategory {
  if (txn.detailedCategory) return txn.detailedCategory;
  switch (txn.category) {
    case "salary":
      return "salary";
    case "refund":
      return "refund";
    case "rent":
      return "rent";
    case "loan_emi":
      return "loan_emi";
    case "groceries":
      return "groceries";
    case "utilities":
      return "electricity";
    case "transportation":
      return "transportation";
    case "insurance":
      return "insurance";
    case "telecom":
      return "internet";
    case "credit_card_bill":
      return "credit_card_repayment";
    case "dining_cafe":
      return "restaurants";
    case "shopping_ecommerce":
      return "ecommerce";
    case "subscriptions":
      return "subscriptions";
    case "fitness_health":
      return "healthcare";
    case "entertainment":
      return "entertainment";
    case "travel":
      return "travel";
    case "internal_transfer":
      return "bank_transfer";
    case "cash_withdrawal":
      return "atm_withdrawal";
    default:
      return "other";
  }
}

export function resolveSpendingPurpose(txn: Transaction): SpendingPurpose {
  if (txn.spendingPurpose) return txn.spendingPurpose;
  if (txn.kind === "internal_transfer" || txn.kind === "atm_withdrawal") {
    return "internal_transfer";
  }
  if (txn.kind === "credit_card_repayment" || txn.category === "loan_emi") {
    return "debt_repayment";
  }
  if (txn.classification === "essential_need") return "essential";
  if (txn.classification === "discretionary_want") return "discretionary";
  return "unknown";
}

function isConsumptionExpense(txn: Transaction): boolean {
  if (
    txn.transactionStatus &&
    txn.transactionStatus !== "completed"
  ) {
    return false;
  }
  return txn.kind === "expense" || txn.kind === "obligation_payment";
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/**
 * Computes 100% deterministic transaction KPIs, daily/weekly/category/merchant/rail
 * analytics, small-expense accumulations, and explainable behavioral intelligence
 * from actual recorded/imported transactions.
 */
export function computeExpenseAndBehaviorAnalytics(
  ledger: FinancialLedgerState,
  options: {
    startDateIso?: string;
    endDateIso?: string;
  } = {}
): ExpenseAnalyticsReport {
  const { startDateIso, endDateIso } = options;

  const filteredTxns = ledger.transactions.filter((t) => {
    const d = getTxnDateIso(t);
    if (startDateIso && d < startDateIso) return false;
    if (endDateIso && d > endDateIso) return false;
    return true;
  });

  const completedTxns = filteredTxns.filter(
    (t) => !t.transactionStatus || t.transactionStatus === "completed"
  );

  let totalIncomePaise: Paise = 0;
  let totalExpensesPaise: Paise = 0;
  let uncategorizedCount = 0;
  let flaggedCount = 0;
  let largestExpense: WorkspaceKpiSummary["largestExpense"] = null;

  let essentialPaise: Paise = 0;
  let discretionaryPaise: Paise = 0;
  let savingsAndInvestmentPaise: Paise = 0;
  let debtRepaymentPaise: Paise = 0;

  const dailyMap = new Map<
    string,
    { essentialPaise: Paise; discretionaryPaise: Paise; totalPaise: Paise }
  >();
  const weeklyAccum = WEEKDAYS.map((dayName) => ({
    dayName,
    essentialPaise: 0,
    discretionaryPaise: 0,
    totalPaise: 0,
    transactionCount: 0,
  }));
  const categoryMap = new Map<
    DetailedTransactionCategory,
    { amountPaise: Paise; count: number; primaryPurpose: SpendingPurpose }
  >();
  const merchantMap = new Map<
    string,
    {
      displayMerchant: string;
      amountPaise: Paise;
      count: number;
      detailedCategory: DetailedTransactionCategory;
    }
  >();
  const modeMap = new Map<PaymentMode, { amountPaise: Paise; count: number }>();
  const bankMap = new Map<
    string,
    { label: string; expensePaise: Paise; incomePaise: Paise; count: number }
  >();

  const accountLabelLookup = new Map<string, string>();
  for (const a of ledger.accounts) {
    accountLabelLookup.set(a.id, `${a.institutionName} (${a.maskedAccountNumber})`);
  }
  for (const c of ledger.creditCards) {
    accountLabelLookup.set(c.id, `${c.issuerName} ${c.cardName} (${c.maskedCardNumber})`);
  }

  let minDate = "";
  let maxDate = "";

  for (const txn of filteredTxns) {
    const detailed = resolveDetailedCategory(txn);
    const purpose = resolveSpendingPurpose(txn);
    if (
      (detailed === "other" || purpose === "unknown") &&
      txn.kind === "expense"
    ) {
      uncategorizedCount++;
    }
    if (
      txn.riskStatus === "flagged_review" ||
      txn.riskStatus === "marked_suspicious"
    ) {
      flaggedCount++;
    }
  }

  for (const txn of completedTxns) {
    const dateIso = getTxnDateIso(txn);
    if (!minDate || dateIso < minDate) minDate = dateIso;
    if (!maxDate || dateIso > maxDate) maxDate = dateIso;

    const detailed = resolveDetailedCategory(txn);
    const purpose = resolveSpendingPurpose(txn);

    if (detailed === "investment" || detailed === "savings_transfer") {
      savingsAndInvestmentPaise += txn.amountPaise;
    }
    if (
      detailed === "loan_emi" ||
      detailed === "credit_card_repayment" ||
      purpose === "debt_repayment"
    ) {
      debtRepaymentPaise += txn.amountPaise;
    }

    const acctKey = txn.creditCardId ?? txn.sourceAccountId ?? "unassigned";
    const acctLabel = accountLabelLookup.get(acctKey) ?? "Other Account";
    const bankEntry = bankMap.get(acctKey) ?? {
      label: acctLabel,
      expensePaise: 0,
      incomePaise: 0,
      count: 0,
    };

    if (txn.kind === "income") {
      totalIncomePaise += txn.amountPaise;
      bankEntry.incomePaise += txn.amountPaise;
      bankEntry.count++;
      bankMap.set(acctKey, bankEntry);
      continue;
    }

    if (!isConsumptionExpense(txn)) {
      continue;
    }

    totalExpensesPaise += txn.amountPaise;
    bankEntry.expensePaise += txn.amountPaise;
    bankEntry.count++;
    bankMap.set(acctKey, bankEntry);

    if (
      !largestExpense ||
      txn.amountPaise > largestExpense.amountPaise
    ) {
      largestExpense = {
        id: txn.id,
        merchant: txn.merchant,
        amountPaise: txn.amountPaise,
        dateIso,
      };
    }

    const isEss =
      purpose === "essential" ||
      purpose === "debt_repayment" ||
      txn.classification === "essential_need";

    if (isEss) {
      essentialPaise += txn.amountPaise;
    } else {
      discretionaryPaise += txn.amountPaise;
    }

    // Daily rollup
    const dayEntry = dailyMap.get(dateIso) ?? {
      essentialPaise: 0,
      discretionaryPaise: 0,
      totalPaise: 0,
    };
    if (isEss) dayEntry.essentialPaise += txn.amountPaise;
    else dayEntry.discretionaryPaise += txn.amountPaise;
    dayEntry.totalPaise += txn.amountPaise;
    dailyMap.set(dateIso, dayEntry);

    // Day-of-week rollup
    const [yr = 2026, mo = 1, dy = 1] = dateIso.split("-").map(Number);
    const dow = new Date(Date.UTC(yr, mo - 1, dy)).getUTCDay();
    const wkEntry = weeklyAccum[dow]!;
    if (isEss) wkEntry.essentialPaise += txn.amountPaise;
    else wkEntry.discretionaryPaise += txn.amountPaise;
    wkEntry.totalPaise += txn.amountPaise;
    wkEntry.transactionCount++;

    // Category rollup
    const catEntry = categoryMap.get(detailed) ?? {
      amountPaise: 0,
      count: 0,
      primaryPurpose: purpose,
    };
    catEntry.amountPaise += txn.amountPaise;
    catEntry.count++;
    categoryMap.set(detailed, catEntry);

    // Merchant rollup
    const merchKey = txn.normalizedMerchant || normalizeMerchantKey(txn.merchant);
    const merchEntry = merchantMap.get(merchKey) ?? {
      displayMerchant: txn.merchant,
      amountPaise: 0,
      count: 0,
      detailedCategory: detailed,
    };
    merchEntry.amountPaise += txn.amountPaise;
    merchEntry.count++;
    merchantMap.set(merchKey, merchEntry);

    // Payment rail rollup
    const modeEntry = modeMap.get(txn.paymentMode) ?? {
      amountPaise: 0,
      count: 0,
    };
    modeEntry.amountPaise += txn.amountPaise;
    modeEntry.count++;
    modeMap.set(txn.paymentMode, modeEntry);
  }

  // Span days for average daily expenditure
  let spanDays = 1;
  if (minDate && maxDate) {
    const [y1 = 2026, m1 = 1, d1 = 1] = minDate.split("-").map(Number);
    const [y2 = 2026, m2 = 1, d2 = 1] = maxDate.split("-").map(Number);
    spanDays = Math.max(
      1,
      Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000) + 1
    );
  }

  const averageDailyExpenditurePaise =
    totalExpensesPaise > 0 ? Math.round(totalExpensesPaise / spanDays) : 0;

  const dailyTrend: DailySpendPoint[] = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateIso, vals]) => ({
      dateIso,
      shortLabel: dateIso.slice(5), // MM-DD
      ...vals,
    }));

  const categoryBreakdown: DetailedCategoryRollup[] = Array.from(
    categoryMap.entries()
  )
    .sort(([, a], [, b]) => b.amountPaise - a.amountPaise)
    .map(([detailedCategory, info]) => ({
      detailedCategory,
      label: DETAILED_CATEGORY_LABELS[detailedCategory],
      amountPaise: info.amountPaise,
      sharePercent:
        totalExpensesPaise > 0
          ? Number(((info.amountPaise / totalExpensesPaise) * 100).toFixed(1))
          : 0,
      count: info.count,
      primaryPurpose: info.primaryPurpose,
    }));

  const topMerchants: MerchantSpendRollup[] = Array.from(merchantMap.entries())
    .sort(([, a], [, b]) => b.amountPaise - a.amountPaise)
    .slice(0, 10)
    .map(([normalizedMerchant, info]) => ({
      normalizedMerchant,
      ...info,
    }));

  const paymentMethods: PaymentMethodRollup[] = Array.from(modeMap.entries())
    .sort(([, a], [, b]) => b.amountPaise - a.amountPaise)
    .map(([paymentMode, info]) => ({
      paymentMode,
      label: PAYMENT_MODE_LABELS[paymentMode],
      amountPaise: info.amountPaise,
      count: info.count,
      sharePercent:
        totalExpensesPaise > 0
          ? Number(((info.amountPaise / totalExpensesPaise) * 100).toFixed(1))
          : 0,
    }));

  const bankBreakdown: BankExpenseRollup[] = Array.from(bankMap.entries())
    .sort(([, a], [, b]) => b.expensePaise - a.expensePaise)
    .map(([id, info]) => ({ id, ...info }));

  const effectiveIncomeBase =
    totalIncomePaise > 0
      ? totalIncomePaise
      : ledger.config.monthlyNetSalaryPaise;

  const savingsRatePercent =
    effectiveIncomeBase > 0
      ? Number(
          Math.max(
            -100,
            ((effectiveIncomeBase - totalExpensesPaise) / effectiveIncomeBase) * 100
          ).toFixed(1)
        )
      : 0;

  const recurringAllocatedPaise = ledger.obligations.reduce(
    (s, o) => s + o.allocatedPaise,
    0
  );
  const recurringBurdenPercent =
    effectiveIncomeBase > 0
      ? Number(((recurringAllocatedPaise / effectiveIncomeBase) * 100).toFixed(1))
      : 0;

  // ==================== SMALL-EXPENSE ACCUMULATION & BEHAVIORAL SIGNALS ====================
  const activeMonth = ledger.config.activeCycleMonth;
  const activeMonthTxns = ledger.transactions.filter(
    (t) =>
      getTxnDateIso(t).startsWith(activeMonth) && isConsumptionExpense(t)
  );

  // Previous month comparison
  const [actYr = 2026, actMo = 12] = activeMonth.split("-").map(Number);
  const prevDate = new Date(Date.UTC(actYr, actMo - 2, 1));
  const prevMonthStr = `${prevDate.getUTCFullYear()}-${String(
    prevDate.getUTCMonth() + 1
  ).padStart(2, "0")}`;
  const prevMonthTxns = ledger.transactions.filter(
    (t) =>
      getTxnDateIso(t).startsWith(prevMonthStr) && isConsumptionExpense(t)
  );

  const smallExpenseAccumulations: SmallExpenseAccumulationItem[] = [];
  const microGroups = new Map<
    string,
    { label: string; count: number; sumPaise: Paise }
  >();

  for (const t of activeMonthTxns) {
    const det = resolveDetailedCategory(t);
    const isMicroOrHabit =
      t.amountPaise <= 30_000 || // <= ₹300
      det === "tea_snacks" ||
      det === "food_delivery" ||
      det === "breakfast";
    if (!isMicroOrHabit) continue;

    const groupKey =
      det === "tea_snacks" || det === "food_delivery" || det === "breakfast"
        ? det
        : t.normalizedMerchant || normalizeMerchantKey(t.merchant);
    const label =
      det === "tea_snacks" || det === "food_delivery" || det === "breakfast"
        ? DETAILED_CATEGORY_LABELS[det]
        : t.merchant;

    const cur = microGroups.get(groupKey) ?? { label, count: 0, sumPaise: 0 };
    cur.count++;
    cur.sumPaise += t.amountPaise;
    microGroups.set(groupKey, cur);
  }

  for (const [, grp] of microGroups.entries()) {
    if (grp.count >= 3 && grp.sumPaise > 0) {
      smallExpenseAccumulations.push({
        categoryOrMerchant: grp.label,
        occurrenceCount: grp.count,
        averageTicketPaise: Math.round(grp.sumPaise / grp.count),
        recordedMonthlyTotalPaise: grp.sumPaise,
        projectedAnnualPaise: grp.sumPaise * 12,
        projectionAssumption: `Assumes ${activeMonth} pace (${formatINR(grp.sumPaise)}/month across ${grp.count} payments) repeats over 12 months`,
      });
    }
  }
  smallExpenseAccumulations.sort(
    (a, b) => b.recordedMonthlyTotalPaise - a.recordedMonthlyTotalPaise
  );

  // Deterministic grounded sentence insights + Behavioral Signals
  const deterministicInsights: string[] = [];
  const behavioralSignals: BehavioralSignal[] = [];

  // 1. Tea & snacks / micro-habit insight
  const teaRollup = activeMonthTxns.filter(
    (t) => resolveDetailedCategory(t) === "tea_snacks"
  );
  if (teaRollup.length > 0) {
    const teaSum = teaRollup.reduce((s, t) => s + t.amountPaise, 0);
    deterministicInsights.push(
      `You spent ${formatINR(teaSum)} on tea and snacks across ${teaRollup.length} payments in ${activeMonth}.`
    );
  }

  if (smallExpenseAccumulations.length > 0) {
    const topMicro = smallExpenseAccumulations[0]!;
    behavioralSignals.push({
      id: "beh-small-expenses",
      kind: "frequent_small_expenses",
      severity: "info",
      title: `Recurring small spends in ${topMicro.categoryOrMerchant}`,
      explanation: `${topMicro.occurrenceCount} small payments averaged ${formatINR(topMicro.averageTicketPaise)} each, adding up to ${formatINR(topMicro.recordedMonthlyTotalPaise)} in ${activeMonth} (${formatINR(topMicro.projectedAnnualPaise)}/year if unchanged).`,
      recommendation:
        "Small daily habits are completely fine when intentional—consider setting a dedicated weekly UPI pocket allowance so micro-spends stay predictable.",
      metricBadge: `${formatINR(topMicro.recordedMonthlyTotalPaise)} this month`,
    });
  }

  // 2. Month-over-Month Category Increase Detection
  const activeCatTotals = new Map<DetailedTransactionCategory, Paise>();
  const prevCatTotals = new Map<DetailedTransactionCategory, Paise>();
  for (const t of activeMonthTxns) {
    const c = resolveDetailedCategory(t);
    activeCatTotals.set(c, (activeCatTotals.get(c) ?? 0) + t.amountPaise);
  }
  for (const t of prevMonthTxns) {
    const c = resolveDetailedCategory(t);
    prevCatTotals.set(c, (prevCatTotals.get(c) ?? 0) + t.amountPaise);
  }

  for (const [cat, curSum] of activeCatTotals.entries()) {
    const prevSum = prevCatTotals.get(cat) ?? 0;
    if (prevSum >= 50_000 && curSum > prevSum * 1.25 && curSum - prevSum >= 100_000) {
      const pct = Math.round(((curSum - prevSum) / prevSum) * 100);
      const label = DETAILED_CATEGORY_LABELS[cat];
      deterministicInsights.push(
        `${label} expenses increased by ${pct}% (${formatINR(curSum)} vs ${formatINR(prevSum)} in ${prevMonthStr}).`
      );
      behavioralSignals.push({
        id: `beh-cat-spike-${cat}`,
        kind: "unusual_category_increase",
        severity: pct >= 50 ? "caution" : "info",
        title: `${label} is up ${pct}% vs last month`,
        explanation: `Recorded ${label.toLowerCase()} spending reached ${formatINR(curSum)} in ${activeMonth}, compared with ${formatINR(prevSum)} in ${prevMonthStr}.`,
        recommendation: `Review recent ${label.toLowerCase()} transactions to check if this was a one-off purchase or a creeping monthly baseline.`,
        metricBadge: `+${pct}% MoM`,
      });
    }
  }

  // 3. Subscriptions Leakage / Burden
  const subTxns = activeMonthTxns.filter(
    (t) => resolveDetailedCategory(t) === "subscriptions"
  );
  if (subTxns.length > 0) {
    const subSum = subTxns.reduce((s, t) => s + t.amountPaise, 0);
    deterministicInsights.push(
      `${subTxns.length} recurring subscription payment${subTxns.length === 1 ? "" : "s"} cost ${formatINR(subSum)} in ${activeMonth}.`
    );
    if (subTxns.length >= 2) {
      behavioralSignals.push({
        id: "beh-subscriptions",
        kind: "subscription_burden",
        severity: "info",
        title: `${subTxns.length} active subscriptions detected`,
        explanation: `Recurring digital memberships totaled ${formatINR(subSum)} in ${activeMonth} (${formatINR(subSum * 12)}/year at current rates).`,
        recommendation:
          "Audit auto-renewing mandates for any streaming or software plans you have not used in the past 30 days.",
        metricBadge: `${formatINR(subSum)}/mo`,
      });
    }
  }

  // 4. Payday Overspending Analysis (first 5 days after salaryCreditDay)
  const salaryDay = ledger.config.salaryCreditDay || 1;
  const activeDiscretionary = activeMonthTxns.filter(
    (t) => resolveSpendingPurpose(t) === "discretionary"
  );
  const totalActDisc = activeDiscretionary.reduce((s, t) => s + t.amountPaise, 0);
  if (totalActDisc >= 300_000) {
    const paydayWindowSpend = activeDiscretionary
      .filter((t) => {
        const dayNum = Number(getTxnDateIso(t).slice(8, 10));
        return dayNum >= salaryDay && dayNum <= salaryDay + 5;
      })
      .reduce((s, t) => s + t.amountPaise, 0);

    const paydayShare = Math.round((paydayWindowSpend / totalActDisc) * 100);
    if (paydayShare >= 45) {
      behavioralSignals.push({
        id: "beh-payday-surge",
        kind: "payday_overspending",
        severity: "caution",
        title: "Payday-week spending concentration",
        explanation: `${paydayShare}% (${formatINR(paydayWindowSpend)}) of your ${activeMonth} discretionary spending occurred within 5 days of payday.`,
        recommendation:
          "Wait 48 hours on non-essential purchases above ₹2,000 right after salary day so mid-month daily allowance stays comfortable.",
        metricBadge: `${paydayShare}% in 5 days`,
      });
    }
  }

  // 5. Credit Dependency Check
  const creditCardActiveSpend = activeMonthTxns
    .filter((t) => t.paymentMode === "CREDIT_CARD" || Boolean(t.creditCardId))
    .reduce((s, t) => s + t.amountPaise, 0);
  const activeTotalSpend = activeMonthTxns.reduce((s, t) => s + t.amountPaise, 0);
  if (activeTotalSpend > 0 && creditCardActiveSpend / activeTotalSpend >= 0.4) {
    const ccShare = Math.round((creditCardActiveSpend / activeTotalSpend) * 100);
    behavioralSignals.push({
      id: "beh-credit-dependency",
      kind: "credit_dependency",
      severity: "caution",
      title: `${ccShare}% of monthly consumption is on credit cards`,
      explanation: `${formatINR(creditCardActiveSpend)} out of ${formatINR(activeTotalSpend)} in ${activeMonth} was charged to credit cards.`,
      recommendation:
        "Ensure unbilled card spends remain covered by liquid bank balances so you always pay 100% of statement dues without revolving interest.",
      metricBadge: `${ccShare}% Credit Share`,
    });
  }

  // 6. Safe-to-Spend Pacing / Shortfall Check
  const safeBreakdown = calculateSafeToSpend(ledger);
  if (safeBreakdown.isShortfall) {
    deterministicInsights.push(
      `Your commitments currently exceed liquid balances by ${formatINR(safeBreakdown.shortfallAmountPaise)} before next payday.`
    );
    behavioralSignals.push({
      id: "beh-shortfall-alert",
      kind: "cash_shortfall_or_low_savings",
      severity: "high",
      title: `Projected ${formatINR(safeBreakdown.shortfallAmountPaise)} cashflow shortfall`,
      explanation: `After reserving ${formatINR(safeBreakdown.protectedSavingsPaise)} in protected savings and ${formatINR(safeBreakdown.remainingUnpaidObligationsPaise)} for unpaid bills, Safe-to-Spend is negative.`,
      recommendation:
        "Pause non-essential discretionary purchases or temporarily reduce this cycle's new savings target until next salary credit.",
      metricBadge: `−${formatINR(safeBreakdown.shortfallAmountPaise)}`,
    });
  } else {
    deterministicInsights.push(
      `Your unreserved Safe-to-Spend stands at ${formatINR(safeBreakdown.safeToSpendPaise)} (${formatINR(safeBreakdown.dailySpendingAllowancePaise)}/day across ${safeBreakdown.daysUntilNextSalary} days).`
    );
  }

  return {
    kpis: {
      totalIncomePaise,
      totalExpensesPaise,
      netCashFlowPaise: totalIncomePaise - totalExpensesPaise,
      transactionCount: filteredTxns.length,
      averageDailyExpenditurePaise,
      largestExpense,
      uncategorizedCount,
      flaggedCount,
    },
    dailyTrend,
    weeklyPatterns: weeklyAccum,
    categoryBreakdown,
    topMerchants,
    paymentMethods,
    bankBreakdown,
    purposeSplit: {
      essentialPaise,
      discretionaryPaise,
      savingsAndInvestmentPaise,
      debtRepaymentPaise,
    },
    savingsRatePercent,
    recurringBurdenPercent,
    deterministicInsights,
    smallExpenseAccumulations,
    behavioralSignals,
  };
}
