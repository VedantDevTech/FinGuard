import type { Paise } from "@/features/finance/currency";
import type {
  DetailedTransactionCategory,
  PaymentMode,
  RiskSeverityTier,
  SpendingPurpose,
} from "@/features/finance/types";

export type InboxSourceKind =
  | "bank_sms"
  | "transaction_email"
  | "upi_notification"
  | "suspicious_message"
  | "payment_screenshot"
  | "receipt_image"
  | "qr_image"
  | "financial_document"
  | "bank_statement"
  | "account_aggregator"
  | "android_companion"
  | "manual_entry";

export type SourceReliabilityTier =
  | "low"
  | "medium"
  | "high"
  | "authoritative_bank_api";

/**
 * 7 canonical verification states required by Phase 3.5 Section 3.
 * Note: `bank_confirmed` is reserved strictly for authenticated authoritative
 * bank feeds (e.g. live Account Aggregator) — never manual/SMS/CSV uploads.
 */
export type TransactionVerificationStatus =
  | "detected"
  | "pending_verification"
  | "corroborated"
  | "user_confirmed"
  | "bank_confirmed"
  | "conflicting_evidence"
  | "reversed";

export type FinancialMessageClassification =
  | "money_credited"
  | "money_debited"
  | "salary_received"
  | "upi_payment"
  | "upi_money_received"
  | "atm_withdrawal"
  | "debit_card_purchase"
  | "credit_card_purchase"
  | "credit_card_repayment"
  | "loan_disbursement"
  | "emi_deduction"
  | "refund"
  | "reversal"
  | "bank_transfer"
  | "interest_credit"
  | "cashback"
  | "subscription_renewal"
  | "upcoming_bill"
  | "failed_transaction"
  | "pending_transaction"
  | "suspicious_message"
  | "non_financial_message";

export type CreditIncomeSubtype =
  | "salary"
  | "freelance_income"
  | "business_income"
  | "personal_transfer"
  | "refund"
  | "loan_disbursement"
  | "interest"
  | "cashback"
  | "internal_account_transfer"
  | "unknown_credit";

export interface TransactionSupportingEvidence {
  id: string;
  canonicalTransactionId: string;
  sourceKind: InboxSourceKind;
  sourceReliability: SourceReliabilityTier;
  institutionName?: string;
  maskedAccount?: string;
  extractedDateIso?: string;
  extractedTime?: string;
  hasExplicitTime: boolean;
  notificationDeliveredAtIso?: string;
  importedAtIso: string;
  amountPaise: Paise;
  direction: "debit" | "credit";
  merchantOrSender: string;
  upiId?: string;
  upiReference?: string;
  bankReference?: string;
  runningBalancePaise?: Paise;
  /** Sanitized summary only — raw SMS/email body is never permanently stored */
  sanitizedSummary: string;
}

export interface ParsedFinancialMessage {
  classification: FinancialMessageClassification;
  creditSubtype?: CreditIncomeSubtype;
  detectedSourceKind: InboxSourceKind;
  institutionName?: string;
  maskedAccount?: string;
  direction?: "debit" | "credit";
  amountPaise?: Paise;
  runningBalancePaise?: Paise;
  transactionDateIso?: string;
  transactionTime?: string;
  hasExplicitTime: boolean;
  merchantOrCounterparty?: string;
  normalizedMerchant?: string;
  upiId?: string;
  upiReference?: string;
  bankReference?: string;
  paymentMode?: PaymentMode;
  detailedCategory?: DetailedTransactionCategory;
  spendingPurpose?: SpendingPurpose;
  isPaymentRequestOnly: boolean;
  isPromotionalOrNonFinancial: boolean;
  containsSensitiveOtpOrPin: boolean;
  hasRefundPressureLanguage: boolean;
  detectedDomains: string[];
  heuristicRiskIndicators: string[];
  confidence: number;
  sanitizedSummary: string;
}

export type InboxItemResolutionStatus =
  | "needs_review"
  | "pending_credit_confirmation"
  | "merged_into_ledger"
  | "recorded_new_transaction"
  | "security_quarantined"
  | "discarded_non_financial"
  | "dismissed";

export interface FinancialInboxItem {
  id: string;
  createdAtIso: string;
  sourceKind: InboxSourceKind;
  classification: FinancialMessageClassification;
  creditSubtype?: CreditIncomeSubtype;
  institutionName?: string;
  targetAccountId?: string;
  maskedAccount?: string;
  direction?: "debit" | "credit";
  amountPaise?: Paise;
  transactionDateIso?: string;
  transactionTime?: string;
  hasExplicitTime: boolean;
  merchantOrCounterparty: string;
  upiId?: string;
  upiReference?: string;
  bankReference?: string;
  paymentMode?: PaymentMode;
  detailedCategory?: DetailedTransactionCategory;
  spendingPurpose?: SpendingPurpose;
  verificationStatus: TransactionVerificationStatus;
  resolutionStatus: InboxItemResolutionStatus;
  linkedTransactionId?: string;
  candidateMatchTransactionId?: string;
  reconciliationExplanation: string;
  riskTier: RiskSeverityTier;
  riskScore: number;
  riskIndicators: string[];
  sanitizedSummary: string;
}

export type ScamArchetype =
  | "fake_kyc_update"
  | "electricity_disconnection"
  | "fake_reward_points"
  | "fake_tax_refund"
  | "fake_courier_customs"
  | "fake_job_fee"
  | "investment_return_scam"
  | "lottery_prize_scam"
  | "fake_loan_approval"
  | "digital_arrest_impersonation"
  | "fake_customer_support"
  | "upi_collect_pin_scam"
  | "fake_payment_confirmation_refund"
  | "malicious_apk_request"
  | "otp_credential_phishing"
  | "suspicious_qr_collect"
  | "none_detected";

export interface ScamScanResult {
  mode: "gemini_live" | "deterministic_only" | "missing_credentials" | "otp_excluded" | "rate_limited" | "api_error";
  modelUsed?: string;
  transparentError?: string;
  riskLevel: "low" | "medium" | "high" | "critical";
  riskIndicators: string[];
  suspectedScamType: ScamArchetype;
  explanation: string;
  recommendedActions: string[];
  uncertainties: string[];
  extractedAmountPaise?: Paise;
  detectedDomains: string[];
  scannedAtIso: string;
}

export interface FakeCreditVerificationReport {
  claimedAmountPaise: Paise;
  claimedSender?: string;
  claimedReference?: string;
  matchedLedgerTransactions: {
    id: string;
    dateIso: string;
    merchant: string;
    amountPaise: Paise;
    verificationStatus: TransactionVerificationStatus;
  }[];
  hasExactVerifiedMatch: boolean;
  hasRefundUrgencyPressure: boolean;
  dataFreshnessNote: string;
  verdictBanner: string;
  guidanceSteps: string[];
}

export interface DecodedUpiQrAnalysis {
  rawSchemePrefix: string;
  isValidUpiPayload: boolean;
  isPaymentOutflowInstruction: boolean;
  payeeName?: string;
  payeeUpiId?: string;
  requestedAmountPaise?: Paise;
  currency: string;
  transactionNote?: string;
  isKnownRecipient: boolean;
  previousPaymentsCount: number;
  exceedsSafeToSpend: boolean;
  safeToSpendPaise: Paise;
  projectedSafeToSpendAfterPaise?: Paise;
  exceedsLargeThreshold: boolean;
  exceedsUnknownPayeeThreshold: boolean;
  claimedAsReceivingMoneyTrap: boolean;
  riskTier: RiskSeverityTier;
  warnings: string[];
  limitationsNote: string;
}

export interface SecurityPreferences {
  nightWindowStartHour: number; // Default 23 (11 PM)
  nightWindowEndHour: number; // Default 6 (6 AM)
  nightTransactionThresholdPaise: Paise; // Default ₹2,000
  largeTransactionThresholdPaise: Paise; // Default ₹20,000
  unknownBeneficiaryThresholdPaise: Paise; // Default ₹5,000
  rapidTransactionCountThreshold: number; // Default 5
  rapidTransactionWindowMinutes: number; // Default 2
  /** Sleep Guard (Active Monitoring & Alerting during user sleeping hours) */
  sleepGuardEnabled?: boolean; // Default true
  sleepWindowStartHour?: number; // Default 23
  sleepWindowEndHour?: number; // Default 6
  sleepGuardAlertThresholdPaise?: Paise; // Default ₹1,500
  microTransactionThresholdPaise?: Paise; // Default ₹50
  creditCardSpikeThresholdPaise?: Paise; // Default ₹15,000
  updatedAtIso: string;
}

export type SecurityAlertCategory =
  | "high_risk_payment"
  | "suspicious_message"
  | "unverified_payment_claim"
  | "salary_received"
  | "unusual_expense"
  | "upcoming_emi_reminder"
  | "low_safe_to_spend"
  | "overspending_warning";

export interface SecurityAlertNotification {
  id: string;
  category: SecurityAlertCategory;
  severity: "info" | "warning" | "high" | "critical";
  title: string;
  description: string;
  createdAtIso: string;
  linkedTransactionId?: string;
  linkedInboxItemId?: string;
  supportingEvidenceCount?: number;
  status: "active" | "recognized_safe" | "marked_suspicious" | "dismissed";
  factors: string[];
}
