import type { InboxSourceKind } from "@/features/inbox/types";

export type ConnectionDisplayMode =
  | "live"
  | "sandbox"
  | "manual"
  | "disconnected"
  | "coming_soon";

export type FinancialConnectionId =
  | "conn-account-aggregator"
  | "conn-direct-bank-apis"
  | "conn-gmail-sync"
  | "conn-android-sms"
  | "conn-android-notifications"
  | "conn-upi-evidence"
  | "conn-statement-imports"
  | "conn-manual-entry";

export interface FinancialConnectionRecord {
  id: FinancialConnectionId;
  title: string;
  providerLabel: string;
  mode: ConnectionDisplayMode;
  sourceKind?: InboxSourceKind;
  permissionsSummary: string[];
  lastSyncAtIso?: string;
  importedTransactionCount: number;
  lastError?: string;
  /** Optional active AA consent metadata */
  aaConsentId?: string;
  aaConsentStatus?: "PENDING" | "ACTIVE" | "REVOKED" | "EXPIRED";
  aaConsentExpiresAtIso?: string;
  aaLinkedInstitutions?: string[];
  /** Optional Gmail cursor */
  gmailConnectedEmail?: string;
  gmailLastHistoryId?: string;
  updatedAtIso: string;
}

export interface AaSupportedInstitution {
  fipId: string;
  name: string;
  shortCode: string;
  supportedAccountTypes: ("SAVINGS" | "CURRENT")[];
  sandboxSupported: boolean;
}

export interface NormalizedAaTransaction {
  txnId: string;
  utrOrRef?: string;
  fipId: string;
  institutionName: string;
  maskedAccountNumber: string;
  transactionDateIso: string;
  transactionTime?: string;
  hasExplicitTime: boolean;
  valueDateIso?: string;
  amountPaise: number;
  direction: "debit" | "credit";
  mode: string;
  narration: string;
  runningBalancePaise?: number;
}

export interface NormalizedAaAccountPayload {
  fipId: string;
  institutionName: string;
  maskedAccountNumber: string;
  accountType: "SAVINGS" | "CURRENT";
  currentBalancePaise: number;
  balanceAsOfIso: string;
  transactions: NormalizedAaTransaction[];
}
