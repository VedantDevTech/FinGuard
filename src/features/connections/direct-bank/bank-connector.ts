import type { Transaction } from "@/features/finance/types";
import type {
  FinancialConnectionRecord,
  NormalizedAaAccountPayload,
} from "../types";

/**
 * Module 4 — Extensible Direct Bank API Connector Interface
 * Designed for future regulated official banking partnerships (ISO 20022 / Open Banking).
 *
 * Security & Compliance Invariant:
 * - Never scrapes banking websites.
 * - Never collects internet banking passwords, PINs, CVVs, or OTPs.
 * - Never invents undocumented bank API endpoints.
 */
export interface RegulatedDirectBankConnector {
  readonly connectorId: string;
  readonly institutionName: string;
  readonly shortCode: string;
  readonly partnershipStatus: "coming_soon" | "partner_sandbox" | "live_partner";
  readonly regulatoryDependencies: string[];
  checkHealth(): Promise<{ available: boolean; reason: string }>;
  fetchAuthorizedAccounts(
    accessToken: string
  ): Promise<NormalizedAaAccountPayload[]>;
  normalizeToCanonicalTransactions(
    payload: NormalizedAaAccountPayload
  ): Transaction[];
}

export interface DirectBankPartnerDescriptor {
  connectorId: string;
  institutionName: string;
  shortCode: string;
  status: "coming_soon";
  supportedCapabilities: string[];
  partnershipRequirement: string;
}

export const DIRECT_BANK_CONNECTOR_CATALOG: DirectBankPartnerDescriptor[] = [
  {
    connectorId: "bank-hdfc-partner",
    institutionName: "HDFC Bank",
    shortCode: "HDFC",
    status: "coming_soon",
    supportedCapabilities: [
      "Real-time balance webhook",
      "Bank-authorized Sleep Guard cooling-off hook",
      "Canonical UTR statement feed",
    ],
    partnershipRequirement:
      "Requires direct HDFC Bank Open Banking API partnership & mutual TLS certificate onboarding.",
  },
  {
    connectorId: "bank-sbi-partner",
    institutionName: "State Bank of India",
    shortCode: "SBI",
    status: "coming_soon",
    supportedCapabilities: [
      "YONO / Corporate API statement feed",
      "Step-up adaptive authentication webhook",
    ],
    partnershipRequirement:
      "Requires SBI Open Banking developer partnership & regulatory security audit.",
  },
  {
    connectorId: "bank-icici-partner",
    institutionName: "ICICI Bank",
    shortCode: "ICICI",
    status: "coming_soon",
    supportedCapabilities: [
      "Account balance & statement feed",
      "Card & UPI emergency restriction switch",
    ],
    partnershipRequirement:
      "Requires ICICI Bank API Banking bilateral agreement & production whitelisting.",
  },
  {
    connectorId: "bank-axis-partner",
    institutionName: "Axis Bank",
    shortCode: "AXIS",
    status: "coming_soon",
    supportedCapabilities: ["Open API savings & credit card statement feed"],
    partnershipRequirement:
      "Requires Axis Bank Open API portal onboarding & production certification.",
  },
  {
    connectorId: "bank-kotak-partner",
    institutionName: "Kotak Mahindra Bank",
    shortCode: "KOTAK",
    status: "coming_soon",
    supportedCapabilities: ["Savings ledger & NACH mandate schedule feed"],
    partnershipRequirement:
      "Requires Kotak API Banking partner onboarding.",
  },
];

export function createDefaultFinancialConnections(
  nowIso = "2026-12-20T00:00:00.000Z"
): FinancialConnectionRecord[] {
  return [
    {
      id: "conn-account-aggregator",
      title: "Bank Account Aggregator (Setu AA)",
      providerLabel: "Setu FIU v2 / ReBIT Sahamati",
      mode: "sandbox",
      sourceKind: "account_aggregator",
      permissionsSummary: [
        "Revocable DEPA electronic consent",
        "Read-only deposit balances & UTR statements (HDFC, SBI, ICICI, Axis, Kotak)",
        "Zero banking password access",
      ],
      importedTransactionCount: 0,
      aaConsentStatus: undefined,
      updatedAtIso: nowIso,
    },
    {
      id: "conn-gmail-sync",
      title: "Gmail Financial Synchronization",
      providerLabel: "Google Gmail API v1 (Separate OAuth)",
      mode: "disconnected",
      sourceKind: "transaction_email",
      permissionsSummary: [
        "Optional narrow gmail.readonly scope (separate from login)",
        "Filters bank alerts, statements, EMIs, refunds & phishing only",
        "Excludes OTPs & personal correspondence; raw emails never stored",
      ],
      importedTransactionCount: 0,
      updatedAtIso: nowIso,
    },
    {
      id: "conn-android-sms",
      title: "Android Bank SMS Synchronization",
      providerLabel: "Kotlin Companion App (mobile-android/)",
      mode: "disconnected",
      sourceKind: "bank_sms",
      permissionsSummary: [
        "Opt-in on-device bank sender-ID filter",
        "Strict on-device OTP/PIN exclusion before sync",
        "Manual text paste & share-sheet fallback active",
      ],
      importedTransactionCount: 0,
      updatedAtIso: nowIso,
    },
    {
      id: "conn-android-notifications",
      title: "Android Payment App Notifications",
      providerLabel: "Kotlin NotificationListener (GPay, PhonePe, Paytm)",
      mode: "disconnected",
      sourceKind: "upi_notification",
      permissionsSummary: [
        "Opt-in UPI payment app notification corroboration",
        "Matches UTR/RRN with bank SMS & statements without double-counting",
      ],
      importedTransactionCount: 0,
      updatedAtIso: nowIso,
    },
    {
      id: "conn-upi-evidence",
      title: "UPI Transaction & QR Evidence",
      providerLabel: "Local jsQR + Gemini Receipt Vision",
      mode: "manual",
      sourceKind: "payment_screenshot",
      permissionsSummary: [
        "Local browser UPI QR decoding (never initiates payment)",
        "Consent-gated UPI screenshot & receipt extraction",
      ],
      importedTransactionCount: 0,
      updatedAtIso: nowIso,
    },
    {
      id: "conn-statement-imports",
      title: "Bank & Card Statement Imports",
      providerLabel: "CSV, Excel (.xlsx) & PDF 6-Step Wizard",
      mode: "manual",
      sourceKind: "bank_statement",
      permissionsSummary: [
        "Ephemeral in-memory statement parsing",
        "Historical vs. live balance reconciliation guard",
      ],
      importedTransactionCount: 0,
      updatedAtIso: nowIso,
    },
    {
      id: "conn-manual-entry",
      title: "Manual Transaction Entry",
      providerLabel: "Direct Integer-Paise Ledger",
      mode: "manual",
      sourceKind: "manual_entry",
      permissionsSummary: [
        "Cash, UPI, card, self-transfer & bill settlement entry",
      ],
      importedTransactionCount: 0,
      updatedAtIso: nowIso,
    },
    {
      id: "conn-direct-bank-apis",
      title: "Direct Bank API Adapters",
      providerLabel: "Official Regulated Partner Interface",
      mode: "coming_soon",
      permissionsSummary: [
        "Future regulated bilateral bank webhooks & Sleep Guard intervention",
        "No screen-scraping or credential collection",
      ],
      importedTransactionCount: 0,
      updatedAtIso: nowIso,
    },
  ];
}
