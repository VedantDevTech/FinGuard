import type { InboxSourceKind } from "../types";

export type DataSourceAvailability = "available_now" | "planned_future";

export interface FinancialDataSourceDescriptor {
  id: string;
  title: string;
  availability: DataSourceAvailability;
  sourceKind?: InboxSourceKind;
  privacyScope: string;
  description: string;
  externalDependencyNote?: string;
}

/**
 * Reusable adapter contract for future consent-based financial feeds
 * (Gmail, Android SMS/Notifications, RBI Account Aggregator, Official Bank APIs).
 * Never runs unauthorized background polling and keeps financial permissions
 * strictly separate from Google Sign-In identity scopes.
 */
export interface FinancialSourceAdapter {
  readonly adapterId: string;
  readonly availability: DataSourceAvailability;
  checkAuthorizationStatus(): Promise<"active_manual" | "not_implemented_planned">;
}

export const FINANCIAL_DATA_SOURCES: FinancialDataSourceDescriptor[] = [
  {
    id: "src-manual-entry",
    title: "Manual Transaction Entry",
    availability: "available_now",
    sourceKind: "manual_entry",
    privacyScope: "User-entered integer-paise ledger records",
    description:
      "Record UPI, cash, card, self-transfer, ATM, and bill settlements directly with instant Safe-to-Spend recalculation.",
  },
  {
    id: "src-statement-import",
    title: "Bank & Credit Card Statement Import",
    availability: "available_now",
    sourceKind: "bank_statement",
    privacyScope: "Ephemeral in-memory parsing (CSV, XLSX, PDF)",
    description:
      "6-step import wizard with duplicate detection and historical-vs-live balance reconciliation.",
  },
  {
    id: "src-sms-analysis",
    title: "Bank SMS Text Analysis",
    availability: "available_now",
    sourceKind: "bank_sms",
    privacyScope: "Pasted text only · Raw SMS never stored permanently",
    description:
      "Deterministic Indian bank SMS parser (HDFC, SBI, ICICI, Axis, BoB, Kotak, PNB) with OTP exclusion and multi-source corroboration.",
  },
  {
    id: "src-email-analysis",
    title: "Transaction Email Analysis",
    availability: "available_now",
    sourceKind: "transaction_email",
    privacyScope: "Pasted alert text only · Raw email never stored",
    description:
      "Extracts bank & card email confirmations and merges corroborated evidence without double-deducting expenses.",
  },
  {
    id: "src-screenshot-analysis",
    title: "Payment Screenshot & Receipt Analysis",
    availability: "available_now",
    sourceKind: "payment_screenshot",
    privacyScope: "Explicit consent required before Gemini Vision call",
    description:
      "Extracts UPI receipts and payment screenshots in memory using server-side Gemini multimodal structured output.",
  },
  {
    id: "src-qr-scanner",
    title: "Local UPI QR Code Scanner",
    availability: "available_now",
    sourceKind: "qr_image",
    privacyScope: "100% local browser/Node QR decoding · Never initiates payment",
    description:
      "Decodes UPI payment QR images locally to verify payee VPA, Safe-to-Spend impact, and deceptive 'scan-to-receive' traps.",
  },
  // Planned Future Adapters (Honest Roadmap — Never Shown as Connected)
  {
    id: "src-gmail-api",
    title: "Gmail Financial Alert Sync",
    availability: "planned_future",
    privacyScope: "Separate read-only OAuth consent (not requested during login)",
    description:
      "Planned opt-in adapter to filter bank transaction emails using dedicated narrow OAuth scopes.",
    externalDependencyNote:
      "Requires Google OAuth restricted-scope CASA security verification before production activation.",
  },
  {
    id: "src-android-sms",
    title: "Android Bank SMS Listener",
    availability: "planned_future",
    privacyScope: "On-device companion app permission",
    description:
      "Planned native Android companion module for on-device bank sender-ID filtering.",
    externalDependencyNote:
      "Requires native Android runtime and Google Play SMS permission compliance review.",
  },
  {
    id: "src-android-notifications",
    title: "Android Payment App Notifications",
    availability: "planned_future",
    privacyScope: "On-device NotificationListenerService consent",
    description:
      "Planned adapter to corroborate UPI app notifications with bank SMS alerts on mobile.",
    externalDependencyNote:
      "Requires native Android companion application.",
  },
  {
    id: "src-account-aggregator",
    title: "RBI Account Aggregator (AA) Consent Feed",
    availability: "planned_future",
    privacyScope: "Revocable Sahamati / FIU encrypted consent artefact",
    description:
      "Planned authoritative bank statement & balance feed enabling 'Bank Confirmed' verification state.",
    externalDependencyNote:
      "Requires licensed NBFC-AA / FIU regulatory onboarding and production certifications.",
  },
  {
    id: "src-official-bank-apis",
    title: "Official Bank Partner APIs & Sleep Guard",
    availability: "planned_future",
    privacyScope: "Regulated bank-partner webhook & step-up auth",
    description:
      "Planned bank-authorized adaptive authentication, Sleep Guard night limits, and emergency freeze.",
    externalDependencyNote:
      "Requires direct regulated banking partnerships and NPCI/issuer authorization.",
  },
];
