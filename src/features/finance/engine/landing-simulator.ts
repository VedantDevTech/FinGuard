import { rupeesToPaise, type Paise } from "../currency";
import { calculateSafeToSpend } from "./safe-to-spend";
import type { FinancialLedgerState, SafeToSpendBreakdown } from "../types";

export interface LandingSimulatorInputs {
  /** Monthly net salary credited to primary account (₹) */
  monthlySalaryRupees: number;
  /** Existing savings held across accounts and virtually protected (₹) */
  existingSavingsRupees: number;
  /** Monthly essential expenses EXCLUDING EMIs (rent, groceries, utilities, commute, etc.) (₹) */
  essentialExpensesExclEmiRupees: number;
  /** Monthly loan & card EMI obligations — tracked separately so EMIs are never counted twice (₹) */
  emiObligationsRupees: number;
  /** Additional monthly savings target to reserve this cycle (₹) */
  monthlySavingsTargetRupees: number;
}

export const DEFAULT_SIMULATOR_INPUTS: LandingSimulatorInputs = {
  monthlySalaryRupees: 100_000,
  existingSavingsRupees: 50_000,
  essentialExpensesExclEmiRupees: 55_000,
  emiObligationsRupees: 15_000,
  monthlySavingsTargetRupees: 10_000,
};

export interface LandingSimulatorResult {
  breakdown: SafeToSpendBreakdown;
  essentialExclEmiPaise: Paise;
  emiObligationsPaise: Paise;
  totalCommitmentsPaise: Paise;
  emiToIncomePercent: number;
}

/**
 * Executes the core FinGuard integer-paise Safe-to-Spend engine on visitor-supplied
 * landing-page simulator inputs while strictly separating non-EMI essentials from EMIs
 * so EMI obligations are never counted twice.
 */
export function calculateLandingSimulation(
  inputs: LandingSimulatorInputs
): LandingSimulatorResult {
  const salaryPaise = rupeesToPaise(Math.max(0, inputs.monthlySalaryRupees));
  const existingSavingsPaise = rupeesToPaise(
    Math.max(0, inputs.existingSavingsRupees)
  );
  const essentialExclEmiPaise = rupeesToPaise(
    Math.max(0, inputs.essentialExpensesExclEmiRupees)
  );
  const emiObligationsPaise = rupeesToPaise(
    Math.max(0, inputs.emiObligationsRupees)
  );
  const monthlySavingsTargetPaise = rupeesToPaise(
    Math.max(0, inputs.monthlySavingsTargetRupees)
  );

  const syntheticState: FinancialLedgerState = {
    config: {
      userDisplayName: "Interactive Visitor",
      city: "India",
      activeCycleMonth: "2026-12",
      referenceDateIso: "2026-12-19",
      nextSalaryDateIso: "2027-01-01", // 13 days remaining
      salaryCreditDay: 1,
      monthlyNetSalaryPaise: salaryPaise,
      primarySalaryAccountId: "sim-salary",
      protectedSavingsPaise: existingSavingsPaise,
      monthlySavingsGoalPaise: monthlySavingsTargetPaise,
      savedTowardsGoalThisCyclePaise: 0,
      cashTrackingEnabled: true,
    },
    accounts: [
      {
        id: "sim-salary",
        institutionName: "Primary Salary Bank",
        shortCode: "SAL",
        accountLabel: "Salary Account",
        maskedAccountNumber: "•••• 1001",
        ifscMasked: "SIMB0•••001",
        accountType: "salary_savings",
        isPrimarySalary: true,
        isLiquidEligible: true,
        balancePaise: salaryPaise,
        integrationStatus: "simulated_demo",
        accentHex: "#041335",
      },
      {
        id: "sim-savings",
        institutionName: "Protected Savings Accounts",
        shortCode: "SAV",
        accountLabel: "Existing Savings",
        maskedAccountNumber: "•••• 2002",
        ifscMasked: "SIMB0•••002",
        accountType: "savings",
        isPrimarySalary: false,
        isLiquidEligible: true,
        balancePaise: existingSavingsPaise,
        integrationStatus: "simulated_demo",
        accentHex: "#00B44C",
      },
    ],
    debitCards: [],
    creditCards: [],
    obligations: [
      {
        id: "sim-ob-essentials",
        title: "Essential Living Expenses (Excl. EMIs)",
        category: "rent",
        allocatedPaise: essentialExclEmiPaise,
        paidPaise: 0,
        dueDateIso: "2026-12-25",
        isRecurringMonthly: true,
        payeeLabel: "Rent, Utilities & Groceries",
      },
      {
        id: "sim-ob-emis",
        title: "Monthly Loan & Card EMIs",
        category: "loan_emi",
        allocatedPaise: emiObligationsPaise,
        paidPaise: 0,
        dueDateIso: "2026-12-22",
        isRecurringMonthly: true,
        payeeLabel: "NACH EMI Mandates",
      },
    ],
    loans: [],
    transactions: [],
  };

  const breakdown = calculateSafeToSpend(syntheticState);
  const totalCommitmentsPaise = essentialExclEmiPaise + emiObligationsPaise;
  const emiToIncomePercent =
    salaryPaise > 0
      ? Math.round((emiObligationsPaise / salaryPaise) * 1000) / 10
      : 0;

  return {
    breakdown,
    essentialExclEmiPaise,
    emiObligationsPaise,
    totalCommitmentsPaise,
    emiToIncomePercent,
  };
}
