import type { Paise } from "@/features/finance/currency";
import type {
  DetailedTransactionCategory,
  PaymentMode,
  RiskSeverityTier,
  SpendingPurpose,
  TransactionExecutionStatus,
  TransactionImportSource,
  TransactionKind,
} from "@/features/finance/types";

export type DuplicateCheckStatus =
  | "unique"
  | "confirmed_duplicate"
  | "possible_duplicate_review";

export type BalanceReconciliationMode =
  | "historical_already_reflected"
  | "adjust_current_balance";

export interface SkippedMalformedRow {
  rowNumber: number;
  reason: string;
  rawPreview: string;
}

export interface StagedImportTransaction {
  stagingId: string;
  includeInImport: boolean;
  sourceRowOrPage: string;
  transactionDateIso: string;
  transactionTime?: string;
  hasExplicitTime: boolean;
  valueDateIso?: string;
  bankName?: string;
  maskedAccountIdentifier?: string;
  merchant: string;
  normalizedMerchant: string;
  description: string;
  direction: "debit" | "credit";
  amountPaise: Paise;
  runningBalancePaise?: Paise;
  transactionReference?: string;
  upiReference?: string;
  paymentMode: PaymentMode;
  counterpartyKind: "merchant" | "p2p_transfer" | "self_transfer";
  currency: string;
  transactionStatus: TransactionExecutionStatus;
  kind: TransactionKind;
  detailedCategory: DetailedTransactionCategory;
  spendingPurpose: SpendingPurpose;
  linkedObligationId?: string;
  destinationAccountId?: string;
  extractionConfidence: number;
  categorizationConfidence: number;
  categorizationSource:
    | "merchant_rule"
    | "deterministic"
    | "gemini_ai"
    | "user_confirmed"
    | "uncategorized";
  duplicateStatus: DuplicateCheckStatus;
  duplicateReason?: string;
  matchedExistingTransactionId?: string;
  riskScore: number;
  riskTier: RiskSeverityTier;
  riskFactors: string[];
}

export interface StatementReconciliationCheck {
  hasRunningBalances: boolean;
  openingBalancePaise?: Paise;
  closingBalancePaise?: Paise;
  totalCreditsPaise: Paise;
  totalDebitsPaise: Paise;
  expectedClosingBalancePaise?: Paise;
  discrepancyPaise?: Paise;
  isBalanced: boolean;
  warningMessage?: string;
}

export interface ParsedStatementResult {
  fileName: string;
  importSource: TransactionImportSource;
  detectedInstitution?: string;
  detectedMaskedAccount?: string;
  rows: StagedImportTransaction[];
  skippedMalformedRows: SkippedMalformedRow[];
  reconciliation: StatementReconciliationCheck;
  extractionNotes: string[];
  usedGeminiMultimodal: boolean;
}

export interface ImportReviewMetrics {
  totalDetected: number;
  selectedCount: number;
  incomeCount: number;
  expenseCount: number;
  transferOrNeutralCount: number;
  confirmedDuplicatesCount: number;
  possibleDuplicatesCount: number;
  lowConfidenceCount: number;
  unusualRiskCount: number;
  uncategorizedCount: number;
  selectedCreditsPaise: Paise;
  selectedDebitsPaise: Paise;
  projectedBalanceDeltaPaise: Paise;
}
