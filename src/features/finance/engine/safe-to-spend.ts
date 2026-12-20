import { assertIntegerPaise, type Paise } from "../currency";
import { SPENDING_CATEGORY_LABELS } from "../constants";
import type {
  CategorySpendSummary,
  FinancialAlert,
  FinancialLedgerState,
  MonthlyCashflowPoint,
  SafeToSpendBreakdown,
  SpendingCategory,
} from "../types";

const MS_PER_DAY = 86_400_000;
const DELAYED_SALARY_BUFFER_DAYS = 7;

export interface SalaryTimingMetrics {
  daysUntilNextSalary: number;
  isSalaryDelayed: boolean;
  salaryDelayedByDays: number;
}

/**
 * Evaluates calendar days remaining before next payday AND detects delayed salary
 * when `referenceDateIso` has passed `nextSalaryDateIso`.
 * When salary is delayed, remaining Safe-to-Spend is paced conservatively across
 * a 7-day buffer window rather than encouraging full spend in 1 day.
 */
export function evaluateSalaryTiming(
  referenceDateIso: string,
  nextSalaryDateIso: string
): SalaryTimingMetrics {
  const refParts = referenceDateIso.slice(0, 10).split("-").map(Number);
  const nextParts = nextSalaryDateIso.slice(0, 10).split("-").map(Number);

  const refUtc = Date.UTC(
    refParts[0] ?? 2026,
    (refParts[1] ?? 1) - 1,
    refParts[2] ?? 1
  );
  const nextUtc = Date.UTC(
    nextParts[0] ?? 2027,
    (nextParts[1] ?? 1) - 1,
    nextParts[2] ?? 1
  );

  if (refUtc > nextUtc) {
    const delayedDays = Math.ceil((refUtc - nextUtc) / MS_PER_DAY);
    return {
      daysUntilNextSalary: Math.max(DELAYED_SALARY_BUFFER_DAYS, delayedDays),
      isSalaryDelayed: true,
      salaryDelayedByDays: delayedDays,
    };
  }

  const diffDays = Math.ceil((nextUtc - refUtc) / MS_PER_DAY);
  return {
    daysUntilNextSalary: Math.max(1, diffDays),
    isSalaryDelayed: false,
    salaryDelayedByDays: 0,
  };
}

/**
 * Calculates whole calendar days remaining before the next salary date.
 * Always returns at least 1 day so daily allowance remains well-defined on payday eve.
 */
export function calculateDaysUntilNextSalary(
  referenceDateIso: string,
  nextSalaryDateIso: string
): number {
  return evaluateSalaryTiming(referenceDateIso, nextSalaryDateIso)
    .daysUntilNextSalary;
}

/**
 * Core Deterministic Safe-to-Spend Engine (Integer Paise)
 *
 * Formula:
 *   Safe-to-Spend =
 *     Current Eligible Liquid Balances
 *     - Protected Existing Savings
 *     - Remaining Unpaid Essential Obligations
 *     - Remaining Monthly Savings Reservation
 *     - Uncovered Credit Card Commitments
 *
 * Anti-Double-Counting Guarantees:
 * 1. Internal transfers between owned bank accounts do not change combined balance or Safe-to-Spend.
 * 2. Unused credit card limits are NEVER treated as available cash.
 * 3. Credit card statement dues already reserved inside Essential Obligations (`linkedCreditCardId`)
 *    are subtracted from total credit card outstanding when computing `uncoveredCreditCommitmentsPaise`,
 *    so billed dues are reserved once and new unbilled credit card spends immediately reduce Safe-to-Spend.
 * 4. Paying a reserved bill reduces both bank balance and remaining unpaid obligations equally,
 *    preserving Safe-to-Spend (unless payment exceeds the reserved allocation).
 */
export function calculateSafeToSpend(
  state: FinancialLedgerState
): SafeToSpendBreakdown {
  const { config, accounts, creditCards, obligations, loans } = state;

  let combinedBankBalancePaise: Paise = 0;
  let cashWalletBalancePaise: Paise = 0;
  let eligibleLiquidBalancePaise: Paise = 0;

  for (const account of accounts) {
    const bal = assertIntegerPaise(account.balancePaise, account.accountLabel);
    if (account.accountType === "cash_wallet") {
      cashWalletBalancePaise += bal;
      if (config.cashTrackingEnabled && account.isLiquidEligible) {
        eligibleLiquidBalancePaise += bal;
      }
    } else {
      combinedBankBalancePaise += bal;
      if (account.isLiquidEligible) {
        eligibleLiquidBalancePaise += bal;
      }
    }
  }

  const protectedSavingsPaise = Math.max(
    0,
    assertIntegerPaise(config.protectedSavingsPaise, "protectedSavings")
  );

  let totalAllocatedObligationsPaise: Paise = 0;
  let totalPaidObligationsPaise: Paise = 0;
  let remainingUnpaidObligationsPaise: Paise = 0;

  // Track how much of each credit card's balance is already reserved in unpaid obligations
  const coveredByCardId = new Map<string, Paise>();

  for (const ob of obligations) {
    const allocated = Math.max(0, assertIntegerPaise(ob.allocatedPaise, ob.title));
    const paid = Math.max(0, assertIntegerPaise(ob.paidPaise, `${ob.title}.paid`));
    const remaining = Math.max(0, allocated - paid);

    totalAllocatedObligationsPaise += allocated;
    totalPaidObligationsPaise += Math.min(allocated, paid);
    remainingUnpaidObligationsPaise += remaining;

    if (ob.linkedCreditCardId && remaining > 0) {
      const prev = coveredByCardId.get(ob.linkedCreditCardId) ?? 0;
      coveredByCardId.set(ob.linkedCreditCardId, prev + remaining);
    }
  }

  const monthlySavingsGoalPaise = Math.max(
    0,
    assertIntegerPaise(config.monthlySavingsGoalPaise, "monthlySavingsGoal")
  );
  const savedTowardsGoalPaise = Math.max(
    0,
    assertIntegerPaise(config.savedTowardsGoalThisCyclePaise, "savedTowardsGoal")
  );
  const remainingSavingsReservationPaise = Math.max(
    0,
    monthlySavingsGoalPaise - savedTowardsGoalPaise
  );

  let totalCreditCardOutstandingPaise: Paise = 0;
  let coveredCreditCardDuesPaise: Paise = 0;
  let uncoveredCreditCommitmentsPaise: Paise = 0;
  let unusedCreditLimitPaise: Paise = 0;

  for (const card of creditCards) {
    const statementDue = Math.max(0, assertIntegerPaise(card.statementDuePaise));
    const unbilled = Math.max(0, assertIntegerPaise(card.unbilledSpendsPaise));
    const totalCardOutstanding = statementDue + unbilled;
    const limit = Math.max(0, assertIntegerPaise(card.creditLimitPaise));

    const coveredForCard = Math.min(
      totalCardOutstanding,
      coveredByCardId.get(card.id) ?? 0
    );
    const uncoveredForCard = Math.max(0, totalCardOutstanding - coveredForCard);

    totalCreditCardOutstandingPaise += totalCardOutstanding;
    coveredCreditCardDuesPaise += coveredForCard;
    uncoveredCreditCommitmentsPaise += uncoveredForCard;
    unusedCreditLimitPaise += Math.max(0, limit - totalCardOutstanding);
  }

  let totalLoanOutstandingPaise: Paise = 0;
  for (const loan of loans) {
    totalLoanOutstandingPaise += Math.max(
      0,
      assertIntegerPaise(loan.outstandingPrincipalPaise)
    );
  }

  const totalDebtPaise =
    totalCreditCardOutstandingPaise + totalLoanOutstandingPaise;

  const safeToSpendPaise =
    eligibleLiquidBalancePaise -
    protectedSavingsPaise -
    remainingUnpaidObligationsPaise -
    remainingSavingsReservationPaise -
    uncoveredCreditCommitmentsPaise;

  const isShortfall = safeToSpendPaise < 0;
  const shortfallAmountPaise = isShortfall ? Math.abs(safeToSpendPaise) : 0;

  const timing = evaluateSalaryTiming(
    config.referenceDateIso,
    config.nextSalaryDateIso
  );
  const { daysUntilNextSalary, isSalaryDelayed, salaryDelayedByDays } = timing;

  const dailySpendingAllowancePaise =
    safeToSpendPaise > 0
      ? Math.floor(safeToSpendPaise / daysUntilNextSalary)
      : 0;

  let healthStatus: "healthy" | "caution" | "shortfall" = "healthy";
  let healthLabel = "Protected & Balanced";

  if (isShortfall) {
    healthStatus = "shortfall";
    healthLabel = "Projected Shortfall — Commitments Exceed Liquid Buffer";
  } else if (isSalaryDelayed) {
    healthStatus = "caution";
    healthLabel = `Salary Delayed (${salaryDelayedByDays}d) — Pacing Remaining Buffer`;
  } else if (
    config.monthlyNetSalaryPaise > 0 &&
    safeToSpendPaise < Math.round(config.monthlyNetSalaryPaise * 0.08)
  ) {
    healthStatus = "caution";
    healthLabel = "Tight Buffer — Pace Daily Discretionary Spend";
  }

  return {
    combinedBankBalancePaise,
    cashWalletBalancePaise,
    eligibleLiquidBalancePaise,
    protectedSavingsPaise,
    totalAllocatedObligationsPaise,
    totalPaidObligationsPaise,
    remainingUnpaidObligationsPaise,
    monthlySavingsGoalPaise,
    remainingSavingsReservationPaise,
    totalCreditCardOutstandingPaise,
    coveredCreditCardDuesPaise,
    uncoveredCreditCommitmentsPaise,
    unusedCreditLimitPaise,
    totalLoanOutstandingPaise,
    totalDebtPaise,
    safeToSpendPaise,
    isShortfall,
    shortfallAmountPaise,
    daysUntilNextSalary,
    isSalaryDelayed,
    salaryDelayedByDays,
    dailySpendingAllowancePaise,
    healthStatus,
    healthLabel,
  };
}

const MONTH_NAMES: Record<string, string> = {
  "01": "Jan",
  "02": "Feb",
  "03": "Mar",
  "04": "Apr",
  "05": "May",
  "06": "Jun",
  "07": "Jul",
  "08": "Aug",
  "09": "Sep",
  "10": "Oct",
  "11": "Nov",
  "12": "Dec",
};

function formatCycleLabel(cycleMonth: string): string {
  const [year, month] = cycleMonth.split("-");
  const m = MONTH_NAMES[month ?? ""] ?? month ?? "";
  return `${m} ${year ?? ""}`.trim();
}

/**
 * Computes monthly income vs consumption expenditure across recorded cycles.
 * Excludes internal self-transfers, ATM cash-wallet transfers (when cash tracking is on),
 * and credit card bill settlements (since card purchases are counted at the time of spend).
 */
export function calculateMonthlyCashflowTrend(
  state: FinancialLedgerState
): MonthlyCashflowPoint[] {
  const buckets = new Map<string, MonthlyCashflowPoint>();
  const refundsByMonth = new Map<string, number>();

  for (const txn of state.transactions) {
    let point = buckets.get(txn.cycleMonth);
    if (!point) {
      point = {
        cycleMonth: txn.cycleMonth,
        monthLabel: formatCycleLabel(txn.cycleMonth),
        incomePaise: 0,
        essentialSpendPaise: 0,
        discretionarySpendPaise: 0,
        totalConsumptionPaise: 0,
        internalTransfersPaise: 0,
      };
      buckets.set(txn.cycleMonth, point);
    }

    if (txn.kind === "income") {
      point.incomePaise += txn.amountPaise;
    } else if (txn.kind === "refund") {
      refundsByMonth.set(
        txn.cycleMonth,
        (refundsByMonth.get(txn.cycleMonth) ?? 0) + txn.amountPaise
      );
    } else if (txn.kind === "internal_transfer") {
      point.internalTransfersPaise += txn.amountPaise;
    } else if (txn.kind === "atm_withdrawal") {
      if (!state.config.cashTrackingEnabled) {
        point.discretionarySpendPaise += txn.amountPaise;
      }
    } else if (txn.kind === "credit_card_repayment") {
      // Excluded from consumption spend to prevent double-counting credit card purchases
      continue;
    } else if (txn.kind === "obligation_payment" || txn.kind === "expense") {
      if (txn.classification === "essential_need") {
        point.essentialSpendPaise += txn.amountPaise;
      } else {
        point.discretionarySpendPaise += txn.amountPaise;
      }
    }
  }

  const ordered = Array.from(buckets.values()).sort((a, b) =>
    a.cycleMonth.localeCompare(b.cycleMonth)
  );

  for (const p of ordered) {
    const monthRefunds = refundsByMonth.get(p.cycleMonth) ?? 0;
    if (monthRefunds > 0) {
      const discOffset = Math.min(p.discretionarySpendPaise, monthRefunds);
      p.discretionarySpendPaise -= discOffset;
      const remainingRefund = monthRefunds - discOffset;
      if (remainingRefund > 0) {
        p.essentialSpendPaise = Math.max(0, p.essentialSpendPaise - remainingRefund);
      }
    }
    p.totalConsumptionPaise = p.essentialSpendPaise + p.discretionarySpendPaise;
  }

  return ordered;
}

/**
 * Aggregates consumption spending by category for a given cycle month (horizontal bars).
 */
export function calculateCategoryBreakdown(
  state: FinancialLedgerState,
  cycleMonth = state.config.activeCycleMonth
): CategorySpendSummary[] {
  const byCategory = new Map<
    SpendingCategory,
    {
      amountPaise: Paise;
      classification: "essential_need" | "discretionary_want";
      count: number;
    }
  >();

  for (const txn of state.transactions) {
    if (txn.cycleMonth !== cycleMonth) continue;
    if (
      txn.kind === "income" ||
      txn.kind === "refund" ||
      txn.kind === "internal_transfer" ||
      txn.kind === "credit_card_repayment"
    ) {
      continue;
    }
    if (txn.kind === "atm_withdrawal" && state.config.cashTrackingEnabled) {
      continue;
    }

    const existing = byCategory.get(txn.category);
    const classification =
      txn.classification === "essential_need"
        ? "essential_need"
        : "discretionary_want";

    if (existing) {
      existing.amountPaise += txn.amountPaise;
      existing.count += 1;
    } else {
      byCategory.set(txn.category, {
        amountPaise: txn.amountPaise,
        classification,
        count: 1,
      });
    }
  }

  let totalSpendPaise = 0;
  for (const entry of byCategory.values()) {
    totalSpendPaise += entry.amountPaise;
  }

  const summaries: CategorySpendSummary[] = [];
  for (const [category, entry] of byCategory.entries()) {
    const sharePercent =
      totalSpendPaise > 0
        ? Math.round((entry.amountPaise / totalSpendPaise) * 1000) / 10
        : 0;
    summaries.push({
      category,
      label: SPENDING_CATEGORY_LABELS[category],
      amountPaise: entry.amountPaise,
      sharePercent,
      classification: entry.classification,
      transactionCount: entry.count,
    });
  }

  return summaries.sort((a, b) => b.amountPaise - a.amountPaise);
}

/**
 * Generates deterministic, explainable financial risk and cashflow alerts.
 */
export function deriveFinancialAlerts(
  state: FinancialLedgerState,
  breakdown: SafeToSpendBreakdown
): FinancialAlert[] {
  const alerts: FinancialAlert[] = [];

  if (breakdown.isSalaryDelayed && (breakdown.salaryDelayedByDays ?? 0) > 0) {
    alerts.push({
      id: "alert-salary-delayed",
      severity: "warning",
      title: `Expected Salary Delayed by ${breakdown.salaryDelayedByDays} Day${breakdown.salaryDelayedByDays === 1 ? "" : "s"}`,
      description:
        "Your expected salary credit date has passed without a confirmed salary inflow. FinGuard is conservatively pacing your remaining Safe-to-Spend buffer until your salary arrives.",
      metricLabel: "Salary Delay Guard",
    });
  }

  if (breakdown.isShortfall) {
    alerts.push({
      id: "alert-shortfall",
      severity: "critical",
      title: "Projected Cashflow Shortfall Detected",
      description:
        "Your unpaid essential obligations, protected savings, and credit commitments exceed liquid bank balances. Pause discretionary spending or adjust non-fixed reservations before upcoming bill due dates.",
      metricLabel: "Shortfall Alert",
    });
  } else if (breakdown.healthStatus === "caution") {
    alerts.push({
      id: "alert-tight-buffer",
      severity: "warning",
      title: "Low Safe-to-Spend Cushion Before Next Salary",
      description: `Less than 8% of your monthly salary remains unreserved across the next ${breakdown.daysUntilNextSalary} days.`,
      metricLabel: "Tight Buffer",
    });
  }

  if (breakdown.uncoveredCreditCommitmentsPaise > 0) {
    alerts.push({
      id: "alert-unbilled-cc",
      severity: "warning",
      title: "New Unbilled Credit Card Spends Reserved",
      description:
        "Recent credit card purchases beyond your previous statement due have been automatically deducted from Safe-to-Spend so next month's bill won't surprise you.",
      metricLabel: "Credit Guard",
    });
  }

  const flaggedTxns = state.transactions.filter(
    (t) => t.riskStatus === "flagged_review"
  );
  if (flaggedTxns.length > 0) {
    const latestFlag = flaggedTxns[0];
    if (latestFlag) {
      alerts.push({
        id: "alert-flagged-txn",
        severity: "warning",
        title: `${flaggedTxns.length} Unusual Transaction${flaggedTxns.length > 1 ? "s" : ""} Flagged for Review`,
        description: `${latestFlag.merchant}: ${latestFlag.riskExplanation ?? "Unusual pattern compared to personal spending history."}`,
        metricLabel: "Risk Review",
      });
    }
  }

  const upcomingSoon = state.obligations.filter((ob) => {
    const remaining = ob.allocatedPaise - ob.paidPaise;
    if (remaining <= 0) return false;
    const days = calculateDaysUntilNextSalary(
      state.config.referenceDateIso,
      ob.dueDateIso
    );
    return days <= 5;
  });

  if (upcomingSoon.length > 0) {
    alerts.push({
      id: "alert-upcoming-bills",
      severity: "info",
      title: `${upcomingSoon.length} Reserved Obligation${upcomingSoon.length > 1 ? "s" : ""} Due Within 5 Days`,
      description: `${upcomingSoon.map((o) => o.title).join(", ")} — funds are already virtually reserved in your Safe-to-Spend calculation.`,
      metricLabel: "Reserved & Covered",
    });
  }

  return alerts;
}
