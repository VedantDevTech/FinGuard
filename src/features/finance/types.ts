import type { Paise } from "./currency";
import type { FinancialConnectionRecord } from "@/features/connections/types";
import type {
  FcmRegisteredDevice,
  FinGuardNotificationItem,
} from "@/features/notifications/types";
import type {
  FinancialInboxItem,
  SecurityAlertNotification,
  SecurityPreferences,
  TransactionSupportingEvidence,
  TransactionVerificationStatus,
} from "@/features/inbox/types";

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
  /** Optional per-account protected savings allocation */
  protectedBalancePaise?: Paise;
  integrationStatus: BankIntegrationStatus;
  upiHandle?: string;
  accentHex: string;
  createdAtIso?: string;
  updatedAtIso?: string;
}

export interface DebitCard {
  id: string;
  linkedAccountId: string;
  cardName: string;
  network: "RuPay" | "Visa" | "Mastercard";
  maskedCardNumber: string;
  dailyPosLimitPaise: Paise;
  createdAtIso?: string;
  updatedAtIso?: string;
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
  createdAtIso?: string;
  updatedAtIso?: string;
}

export type ObligationCategory =
  | "rent"
  | "electricity"
  | "water"
  | "utilities"
  | "groceries"
  | "transportation"
  | "insurance"
  | "medical"
  | "education"
  | "subscriptions"
  | "family_support"
  | "telecom"
  | "loan_emi"
  | "credit_card_due"
  | "other_essential";

export type RecurrenceInterval =
  | "monthly"
  | "quarterly"
  | "yearly"
  | "one_time";

export interface EssentialObligation {
  id: string;
  title: string;
  category: ObligationCategory;
  /** Reserved allocation in paise (includes any carried-forward unpaid arrears) */
  allocatedPaise: Paise;
  /** Baseline single-cycle recurring monthly amount in paise */
  monthlyBaselinePaise?: Paise;
  /** Amount already paid/settled in the current salary cycle in paise */
  paidPaise: Paise;
  dueDateIso: string;
  isRecurringMonthly: boolean;
  recurrence?: RecurrenceInterval;
  paymentAccountId?: string;
  /** Links a credit card bill obligation to its CreditCard to prevent double counting */
  linkedCreditCardId?: string;
  /** Links a loan EMI obligation to its LoanSummary to prevent double counting */
  linkedLoanId?: string;
  payeeLabel: string;
  createdAtIso?: string;
  updatedAtIso?: string;
}

export type PaymentMode =
  | "UPI"
  | "UPI_QR"
  | "DEBIT_CARD"
  | "CREDIT_CARD"
  | "NEFT"
  | "RTGS"
  | "IMPS"
  | "NET_BANKING"
  | "AUTO_DEBIT"
  | "NACH_EMI"
  | "ECS"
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
  | "marked_suspicious"
  | "dismissed";

export type DetailedTransactionCategory =
  | "salary"
  | "freelance_income"
  | "business_income"
  | "rent"
  | "groceries"
  | "tea_snacks"
  | "breakfast"
  | "canteen"
  | "restaurants"
  | "food_delivery"
  | "transportation"
  | "fuel"
  | "electricity"
  | "water"
  | "mobile_recharge"
  | "internet"
  | "shopping"
  | "ecommerce"
  | "entertainment"
  | "travel"
  | "healthcare"
  | "education"
  | "subscriptions"
  | "insurance"
  | "loan_emi"
  | "credit_card_repayment"
  | "investment"
  | "savings_transfer"
  | "atm_withdrawal"
  | "bank_transfer"
  | "refund"
  | "other";

export type SpendingPurpose =
  | "essential"
  | "discretionary"
  | "savings"
  | "investment"
  | "debt_repayment"
  | "internal_transfer"
  | "business"
  | "unknown";

export type TransactionImportSource =
  | "manual"
  | "csv"
  | "xlsx"
  | "pdf"
  | "image_receipt"
  | "bank_sms"
  | "transaction_email"
  | "upi_notification"
  | "account_aggregator"
  | "android_companion"
  | "synthetic_demo";

export type TransactionExecutionStatus =
  | "completed"
  | "pending"
  | "failed"
  | "reversed";

export type RiskSeverityTier = "low" | "review_recommended" | "high";

export interface MerchantMemoryRule {
  id: string;
  merchantPattern: string;
  displayLabel: string;
  detailedCategory: DetailedTransactionCategory;
  spendingPurpose: SpendingPurpose;
  enabled: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ImportBatchSummary {
  id: string;
  fileName: string;
  sourceFormat: "csv" | "xlsx" | "pdf" | "image_receipt";
  targetAccountOrCardId: string;
  reconciliationMode: "historical_already_reflected" | "adjust_current_balance";
  totalDetected: number;
  importedCount: number;
  skippedDuplicates: number;
  netBalanceAdjustmentPaise: Paise;
  importedAtIso: string;
}

export interface RecurringPaymentCandidate {
  id: string;
  merchantKey: string;
  merchantDisplay: string;
  detailedCategory: DetailedTransactionCategory;
  cadence: "monthly" | "weekly" | "quarterly";
  averageAmountPaise: Paise;
  minAmountPaise: Paise;
  maxAmountPaise: Paise;
  occurrenceCount: number;
  confidence: number;
  lastDateIso: string;
  estimatedNextDateIso: string;
  evidenceSummary: string;
  alreadyLinkedObligationId?: string;
  status: "suggested" | "confirmed_obligation" | "dismissed";
}

export interface Transaction {
  id: string;
  timestampIso: string;
  /** YYYY-MM-DD date preserved without inventing time when source is date-only */
  transactionDateIso?: string;
  /** Explicit HH:mm(:ss) in Asia/Kolkata ONLY when present in source */
  transactionTime?: string;
  /** True only when an actual timestamp was recorded or extracted */
  hasExplicitTime?: boolean;
  /** Separate statement value date (YYYY-MM-DD) when provided */
  valueDateIso?: string;
  /** Separate ISO timestamp when imported */
  importedAtIso?: string;
  /** YYYY-MM cycle identifier, e.g. '2026-10', '2026-11', '2026-12' */
  cycleMonth: string;
  merchant: string;
  normalizedMerchant?: string;
  description: string;
  amountPaise: Paise;
  kind: TransactionKind;
  paymentMode: PaymentMode;
  category: SpendingCategory;
  detailedCategory?: DetailedTransactionCategory;
  spendingPurpose?: SpendingPurpose;
  classification: NeedVsWant;
  sourceAccountId?: string;
  destinationAccountId?: string;
  creditCardId?: string;
  linkedObligationId?: string;
  /** Statement running balance in paise when present */
  runningBalancePaise?: Paise;
  transactionReference?: string;
  upiReference?: string;
  currency?: string;
  transactionStatus?: TransactionExecutionStatus;
  counterpartyKind?: "merchant" | "p2p_transfer" | "self_transfer";
  importSource?: TransactionImportSource;
  importBatchId?: string;
  sourceRowOrPage?: string;
  extractionConfidence?: number;
  categorizationConfidence?: number;
  categorizationSource?:
    | "merchant_rule"
    | "deterministic"
    | "gemini_ai"
    | "user_confirmed"
    | "uncategorized";
  /** True when imported as historical data already reflected in current balance */
  isHistoricalReconciled?: boolean;
  /** Multi-source verification state (never `bank_confirmed` without authoritative API) */
  verificationStatus?: TransactionVerificationStatus;
  /** Count of corroborated evidence records supporting this canonical transaction */
  supportingEvidenceCount?: number;
  /** Links a refund or reversal back to its original expense transaction */
  reconciledWithTransactionId?: string;
  /** Refunded amount in paise applied against this original expense */
  refundedAmountPaise?: Paise;
  riskScore?: number;
  riskTier?: RiskSeverityTier;
  riskFactors?: string[];
  riskExplanation?: string;
  riskStatus?: RiskReviewStatus;
  createdAtIso?: string;
  updatedAtIso?: string;
}

export interface SalaryAndSavingsConfig {
  userDisplayName: string;
  city: string;
  activeCycleMonth: string;
  /** Cycle month (YYYY-MM) for which primary salary has already been reflected in balance */
  salaryReceivedForCycleMonth?: string;
  referenceDateIso: string;
  nextSalaryDateIso: string;
  salaryCreditDay: number;
  monthlyNetSalaryPaise: Paise;
  additionalMonthlyIncomePaise?: Paise;
  additionalIncomeLabel?: string;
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
  loanType: string;
  principalPaise: Paise;
  outstandingPrincipalPaise: Paise;
  monthlyEmiPaise: Paise;
  interestRatePercent: number;
  remainingTenureMonths: number;
  nextDueDateIso?: string;
  linkedObligationId: string;
  createdAtIso?: string;
  updatedAtIso?: string;
}

export type SavingsGoalCategory =
  | "emergency_fund"
  | "travel"
  | "education"
  | "vehicle"
  | "home_purchase"
  | "custom";

export interface SavingsGoal {
  id: string;
  title: string;
  category: SavingsGoalCategory;
  targetAmountPaise: Paise;
  existingSavedPaise: Paise;
  monthlyContributionPaise: Paise;
  targetDateIso: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type EmploymentType =
  | "salaried"
  | "freelancer"
  | "business_owner"
  | "student";

export type SupportedLanguage = "en" | "hi" | "mr";

export interface NotificationPreferences {
  billReminders: boolean;
  shortfallAlerts: boolean;
  unusualSpendAlerts: boolean;
  weeklyDigest: boolean;
  /** Master Web Push / FCM toggle (opt-in with explicit browser consent) */
  pushEnabled?: boolean;
  /** Mask sensitive amounts and merchants on OS lock screens (enabled by default) */
  privacyLockScreenMasking?: boolean;
  suspiciousTransactions?: boolean;
  midnightActivity?: boolean;
  largeUnusualPayments?: boolean;
  fraudAndPhishing?: boolean;
  lowSafeToSpend?: boolean;
  salaryCredits?: boolean;
  emiAndCardDues?: boolean;
  savingsGoalProgress?: boolean;
  upcomingRecurringBills?: boolean;
}

export interface UserPreferences {
  occupation: string;
  employmentType: EmploymentType;
  preferredLanguage: SupportedLanguage;
  currency: "INR";
  financialPriorities: string[];
  notifications: NotificationPreferences;
  updatedAtIso: string;
}

export interface FinancialLedgerState {
  config: SalaryAndSavingsConfig;
  accounts: BankAccount[];
  debitCards: DebitCard[];
  creditCards: CreditCard[];
  obligations: EssentialObligation[];
  loans: LoanSummary[];
  transactions: Transaction[];
  goals?: SavingsGoal[];
  merchantRules?: MerchantMemoryRule[];
  imports?: ImportBatchSummary[];
  recurringCandidates?: RecurringPaymentCandidate[];
  inboxItems?: FinancialInboxItem[];
  transactionEvidence?: TransactionSupportingEvidence[];
  securityAlerts?: SecurityAlertNotification[];
  securityPreferences?: SecurityPreferences;
  connections?: FinancialConnectionRecord[];
  notifications?: FinGuardNotificationItem[];
  fcmDevices?: FcmRegisteredDevice[];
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
  isSalaryDelayed?: boolean;
  salaryDelayedByDays?: number;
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
