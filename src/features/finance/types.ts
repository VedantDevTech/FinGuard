import type { Paise } from "./currency";

export type AccountType =
  | "salary_savings"
  | "savings"
  | "current"
  | "cash_wallet";

export type BankIntegrationStatus =
  | "simulated_demo"
  | "manual_ledger"
  | "aa_consent_ready";

export interface BankAccount {
  id: string;
  institutionName: string;
  shortCode: string;
  accountLabel: string;
  maskedAccountNumber: string;
  ifscMasked: string;
  accountType: AccountType;
  isPrimarySalary: boolean;
  isLiquidEligible: boolean;
  balancePaise: Paise;
  integrationStatus: BankIntegrationStatus;
  upiHandle?: string;
  accentHex: string;
}

export interface DebitCard {
  id: string;
  linkedAccountId: string;
  cardName: string;
  network: "RuPay" | "Visa" | "Mastercard";
  maskedCardNumber: string;
  dailyPosLimitPaise: Paise;
}

export interface CreditCard {
  id: string;
  issuerName: string;
  cardName: string;
  network: "RuPay" | "Visa" | "Mastercard";
  maskedCardNumber: string;
  creditLimitPaise: Paise;
  /** Billed amount from previous statement cycle */
  statementDuePaise: Paise;
  /** Unbilled discretionary spends in the active cycle */
  unbilledSpendsPaise: Paise;
  minimumDuePaise: Paise;
  statementDay: number;
  dueDateIso: string;
  integrationStatus: BankIntegrationStatus;
}

export type ObligationCategory =
  | "rent"
  | "loan_emi"
  | "groceries"
  | "utilities"
  | "transportation"
  | "insurance"
  | "telecom"
  | "credit_card_due"
  | "other_essential";

export interface EssentialObligation {
  id: string;
  title: string;
  category: ObligationCategory;
  /** Reserved monthly allocation in paise */
  allocatedPaise: Paise;
  /** Amount already paid/settled in the current salary cycle in paise */
  paidPaise: Paise;
  dueDateIso: string;
  isRecurringMonthly: boolean;
  /** Links a credit card bill obligation to its CreditCard to prevent double counting */
  linkedCreditCardId?: string;
  payeeLabel: string;
}

export type PaymentMode =
  | "UPI"
  | "UPI_QR"
  | "DEBIT_CARD"
  | "CREDIT_CARD"
  | "NEFT"
  | "RTGS"
  | "IMPS"
  | "NACH_EMI"
  | "BBPS_UTILITY"
  | "ATM_WITHDRAWAL"
  | "CASH"
  | "INTERNAL_TRANSFER"
  | "INTERNATIONAL_CARD";

export type TransactionKind =
  | "income"
  | "expense"
  | "obligation_payment"
  | "credit_card_repayment"
  | "internal_transfer"
  | "atm_withdrawal"
  | "refund";

export type SpendingCategory =
  | "salary"
  | "refund"
  | "rent"
  | "loan_emi"
  | "groceries"
  | "utilities"
  | "transportation"
  | "insurance"
  | "telecom"
  | "credit_card_bill"
  | "dining_cafe"
  | "shopping_ecommerce"
  | "subscriptions"
  | "fitness_health"
  | "entertainment"
  | "travel"
  | "personal_care"
  | "internal_transfer"
  | "cash_withdrawal"
  | "other_essential"
  | "other_discretionary";

export type NeedVsWant =
  | "essential_need"
  | "discretionary_want"
  | "savings_transfer"
  | "income_inflow"
  | "liability_settlement";

export type RiskReviewStatus =
  | "normal"
  | "flagged_review"
  | "confirmed_safe"
  | "marked_suspicious";

export interface Transaction {
  id: string;
  timestampIso: string;
  /** YYYY-MM cycle identifier, e.g. '2026-10', '2026-11', '2026-12' */
  cycleMonth: string;
  merchant: string;
  description: string;
  amountPaise: Paise;
  kind: TransactionKind;
  paymentMode: PaymentMode;
  category: SpendingCategory;
  classification: NeedVsWant;
  sourceAccountId?: string;
  destinationAccountId?: string;
  creditCardId?: string;
  linkedObligationId?: string;
  riskScore?: number;
  riskExplanation?: string;
  riskStatus?: RiskReviewStatus;
}

export interface SalaryAndSavingsConfig {
  userDisplayName: string;
  city: string;
  activeCycleMonth: string;
  referenceDateIso: string;
  nextSalaryDateIso: string;
  salaryCreditDay: number;
  monthlyNetSalaryPaise: Paise;
  primarySalaryAccountId: string;
  /** Existing protected emergency / goal savings virtually locked across accounts */
  protectedSavingsPaise: Paise;
  /** Additional monthly savings target to reserve from current cycle liquid funds */
  monthlySavingsGoalPaise: Paise;
  /** Amount already locked into protected savings during the current cycle */
  savedTowardsGoalThisCyclePaise: Paise;
  cashTrackingEnabled: boolean;
}

export interface LoanSummary {
  id: string;
  lenderName: string;
  loanType: "Auto & Education Consolidated Loan" | "Home Loan" | "Personal Loan";
  principalPaise: Paise;
  outstandingPrincipalPaise: Paise;
  monthlyEmiPaise: Paise;
  interestRatePercent: number;
  remainingTenureMonths: number;
  linkedObligationId: string;
}

export interface FinancialLedgerState {
  config: SalaryAndSavingsConfig;
  accounts: BankAccount[];
  debitCards: DebitCard[];
  creditCards: CreditCard[];
  obligations: EssentialObligation[];
  loans: LoanSummary[];
  transactions: Transaction[];
}

export interface SafeToSpendBreakdown {
  combinedBankBalancePaise: Paise;
  cashWalletBalancePaise: Paise;
  eligibleLiquidBalancePaise: Paise;
  protectedSavingsPaise: Paise;
  totalAllocatedObligationsPaise: Paise;
  totalPaidObligationsPaise: Paise;
  remainingUnpaidObligationsPaise: Paise;
  monthlySavingsGoalPaise: Paise;
  remainingSavingsReservationPaise: Paise;
  totalCreditCardOutstandingPaise: Paise;
  coveredCreditCardDuesPaise: Paise;
  uncoveredCreditCommitmentsPaise: Paise;
  unusedCreditLimitPaise: Paise;
  totalLoanOutstandingPaise: Paise;
  totalDebtPaise: Paise;
  safeToSpendPaise: Paise;
  isShortfall: boolean;
  shortfallAmountPaise: Paise;
  daysUntilNextSalary: number;
  dailySpendingAllowancePaise: Paise;
  healthStatus: "healthy" | "caution" | "shortfall";
  healthLabel: string;
}

export interface MonthlyCashflowPoint {
  cycleMonth: string;
  monthLabel: string;
  incomePaise: Paise;
  essentialSpendPaise: Paise;
  discretionarySpendPaise: Paise;
  totalConsumptionPaise: Paise;
  internalTransfersPaise: Paise;
}

export interface CategorySpendSummary {
  category: SpendingCategory;
  label: string;
  amountPaise: Paise;
  sharePercent: number;
  classification: "essential_need" | "discretionary_want";
  transactionCount: number;
}

export interface FinancialAlert {
  id: string;
  severity: "critical" | "warning" | "info";
  title: string;
  description: string;
  metricLabel?: string;
}
