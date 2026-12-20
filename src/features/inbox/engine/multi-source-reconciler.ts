import type {
  FinancialConnectionId,
  NormalizedAaAccountPayload,
} from "@/features/connections/types";
import { mapDetailedCategoryToLedger } from "@/features/finance/constants";
import { formatINR } from "@/features/finance/currency";
import { calculateSafeToSpend } from "@/features/finance/engine/safe-to-spend";
import type {
  FinancialLedgerState,
  Transaction,
  TransactionImportSource,
} from "@/features/finance/types";
import {
  DEFAULT_SECURITY_PREFERENCES,
  evaluateAdaptiveTransactionRisk,
} from "@/features/security/engine/adaptive-risk-engine";
import { normalizeMerchantKey } from "@/features/transactions/engine/merchant-normalization";
import type {
  FinancialInboxItem,
  InboxSourceKind,
  ParsedFinancialMessage,
  SecurityAlertNotification,
  SourceReliabilityTier,
  TransactionSupportingEvidence,
} from "../types";
import { parseFinancialMessageDeterministic } from "./message-parser";

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function getSourceReliability(sourceKind: InboxSourceKind): SourceReliabilityTier {
  switch (sourceKind) {
    case "account_aggregator":
    case "bank_statement":
      return "high";
    case "bank_sms":
    case "transaction_email":
    case "android_companion":
      return "medium";
    case "upi_notification":
    case "payment_screenshot":
    case "receipt_image":
      return "medium";
    default:
      return "low";
  }
}

function mapInboxSourceToTxnImportSource(
  sourceKind: InboxSourceKind
): TransactionImportSource {
  if (sourceKind === "account_aggregator") return "account_aggregator";
  if (sourceKind === "android_companion") return "android_companion";
  if (sourceKind === "bank_sms") return "bank_sms";
  if (sourceKind === "transaction_email") return "transaction_email";
  if (sourceKind === "upi_notification") return "upi_notification";
  if (sourceKind === "payment_screenshot" || sourceKind === "receipt_image")
    return "image_receipt";
  if (sourceKind === "bank_statement") return "csv";
  return "manual";
}

function parseTimeSecondsOnDate(
  dateIso: string,
  timeStr?: string,
  hasExplicitTime?: boolean
): number | null {
  if (!hasExplicitTime || !timeStr) return null;
  const [y = 2026, m = 1, d = 1] = dateIso.slice(0, 10).split("-").map(Number);
  const [hh = 0, mm = 0, ss = 0] = timeStr.split(":").map(Number);
  if ([y, m, d, hh, mm, ss].some((n) => Number.isNaN(n))) return null;
  return Math.floor(Date.UTC(y, m - 1, d, hh, mm, ss) / 1000);
}

function resolveMatchingAccountId(
  state: FinancialLedgerState,
  parsed: ParsedFinancialMessage,
  explicitAccountId?: string
): string | undefined {
  if (explicitAccountId) return explicitAccountId;

  const bankAccounts = state.accounts.filter(
    (a) => a.accountType !== "cash_wallet"
  );
  if (parsed.maskedAccount) {
    const digits = parsed.maskedAccount.replace(/\D/g, "").slice(-4);
    if (digits.length >= 3) {
      const byDigits = bankAccounts.find((a) =>
        a.maskedAccountNumber.replace(/\D/g, "").endsWith(digits)
      );
      if (byDigits) return byDigits.id;
    }
  }

  if (parsed.institutionName) {
    const instLower = parsed.institutionName.toLowerCase();
    const byBank = bankAccounts.find((a) =>
      a.institutionName.toLowerCase().includes(instLower)
    );
    if (byBank) return byBank.id;
  }

  return state.config.primarySalaryAccountId || bankAccounts[0]?.id;
}

export interface IngestFinancialMessageResult {
  nextState: FinancialLedgerState;
  inboxItem: FinancialInboxItem;
  parsed: ParsedFinancialMessage;
  createdEvidence?: TransactionSupportingEvidence;
  createdAlert?: SecurityAlertNotification;
  wasIdempotentReplay: boolean;
}

/**
 * Ingests a financial message (SMS, email, UPI notification, screenshot extraction,
 * or suspicious message) into the unified Financial Inbox & Multi-Source Reconciler:
 *
 * Key Guarantees:
 * 1. Idempotent on repeated submissions of the same source message.
 * 2. Discards unrelated personal/promotional messages (`discarded_non_financial`) without touching the ledger.
 * 3. Quarantines scam/phishing or fake-refund-pressure messages (`security_quarantined` / `pending_credit_confirmation`).
 * 4. Holds ALL incoming credits/salaries in `pending_verification` — NEVER increases balances or Safe-to-Spend until confirmed!
 * 5. Corroborates multi-source debits (e.g., PhonePe + HDFC SMS + Email for the same ₹450 Swiggy payment) into ONE canonical transaction while keeping two legitimate identical ₹20 tea payments separate!
 */
export function ingestFinancialMessageToLedger(params: {
  state: FinancialLedgerState;
  rawText: string;
  sourceHint?: InboxSourceKind;
  targetAccountId?: string;
  notificationDeliveredAtIso?: string;
  proximityWindowSeconds?: number;
}): IngestFinancialMessageResult {
  const {
    state,
    rawText,
    sourceHint,
    targetAccountId,
    notificationDeliveredAtIso,
    proximityWindowSeconds = 300, // 5-minute default cross-channel proximity window
  } = params;

  const nowIso = new Date().toISOString();
  const parsed = parseFinancialMessageDeterministic({
    rawText,
    sourceHint,
    merchantRules: state.merchantRules ?? [],
    obligations: state.obligations,
    expectedSalaryPaise: state.config.monthlyNetSalaryPaise,
  });

  const resolvedAccountId = resolveMatchingAccountId(
    state,
    parsed,
    targetAccountId
  );

  // Deterministic idempotency signature for this exact source submission
  const idempotencyKey = fnv1aHex(
    [
      parsed.detectedSourceKind,
      resolvedAccountId ?? "none",
      parsed.classification,
      parsed.amountPaise ?? 0,
      parsed.transactionDateIso ?? "no_date",
      parsed.transactionTime ?? "no_time",
      parsed.upiReference ?? "",
      parsed.bankReference ?? "",
      parsed.sanitizedSummary,
    ].join("|")
  );
  const inboxId = `inb-${idempotencyKey}`;

  const existingInbox = (state.inboxItems ?? []).find((i) => i.id === inboxId);
  if (existingInbox) {
    return {
      nextState: state,
      inboxItem: existingInbox,
      parsed,
      wasIdempotentReplay: true,
    };
  }

  // Case 1: Non-financial personal message, pure OTP code, or promotional spam -> discard cleanly
  if (
    parsed.classification === "non_financial_message" ||
    parsed.isPromotionalOrNonFinancial
  ) {
    const discardedItem: FinancialInboxItem = {
      id: inboxId,
      createdAtIso: nowIso,
      sourceKind: parsed.detectedSourceKind,
      classification: "non_financial_message",
      institutionName: parsed.institutionName,
      maskedAccount: parsed.maskedAccount,
      hasExplicitTime: parsed.hasExplicitTime,
      merchantOrCounterparty: "Non-Financial / Ignored Message",
      verificationStatus: "detected",
      resolutionStatus: "discarded_non_financial",
      reconciliationExplanation: parsed.containsSensitiveOtpOrPin
        ? "Contains sensitive OTP/authentication code without a completed transaction — excluded from AI processing and ledger."
        : "Personal chat or promotional message — discarded without creating any financial record.",
      riskTier: "low",
      riskScore: 0,
      riskIndicators: parsed.heuristicRiskIndicators,
      sanitizedSummary: parsed.sanitizedSummary,
    };

    return {
      nextState: {
        ...state,
        inboxItems: [discardedItem, ...(state.inboxItems ?? [])],
      },
      inboxItem: discardedItem,
      parsed,
      wasIdempotentReplay: false,
    };
  }

  // Case 2: Suspicious / Scam / Phishing message OR Failed/Pending/Request-Only -> never touches balances!
  if (
    parsed.classification === "suspicious_message" ||
    parsed.classification === "failed_transaction" ||
    parsed.classification === "pending_transaction" ||
    parsed.classification === "upcoming_bill" ||
    parsed.isPaymentRequestOnly
  ) {
    const isSuspicious =
      parsed.classification === "suspicious_message" ||
      parsed.heuristicRiskIndicators.length > 0;

    const item: FinancialInboxItem = {
      id: inboxId,
      createdAtIso: nowIso,
      sourceKind: parsed.detectedSourceKind,
      classification: parsed.classification,
      institutionName: parsed.institutionName,
      targetAccountId: resolvedAccountId,
      maskedAccount: parsed.maskedAccount,
      direction: parsed.direction,
      amountPaise: parsed.amountPaise,
      transactionDateIso: parsed.transactionDateIso,
      transactionTime: parsed.transactionTime,
      hasExplicitTime: parsed.hasExplicitTime,
      merchantOrCounterparty:
        parsed.merchantOrCounterparty ?? "Flagged Financial Message",
      upiId: parsed.upiId,
      upiReference: parsed.upiReference,
      bankReference: parsed.bankReference,
      verificationStatus: "detected",
      resolutionStatus: isSuspicious ? "security_quarantined" : "needs_review",
      reconciliationExplanation: isSuspicious
        ? "Quarantined for review — suspicious urgency, link, or collect-request indicators detected. Ledger untouched."
        : parsed.classification === "failed_transaction"
          ? "Declined/failed payment notification — recorded in Inbox history without deducting from your balance."
          : "Upcoming bill or collect request — awaiting action; no money deducted yet.",
      riskTier: isSuspicious ? "high" : "low",
      riskScore: isSuspicious ? 84 : 10,
      riskIndicators: parsed.heuristicRiskIndicators,
      sanitizedSummary: parsed.sanitizedSummary,
    };

    const nextAlerts = [...(state.securityAlerts ?? [])];
    let createdAlert: SecurityAlertNotification | undefined;
    if (isSuspicious) {
      createdAlert = {
        id: `sec-alert-${inboxId}`,
        category: "suspicious_message",
        severity: "critical",
        title: "Suspicious Financial Message Quarantined",
        description:
          parsed.heuristicRiskIndicators.join(" · ") ||
          "Message exhibits phishing or coercion indicators. Do not click links or share codes.",
        createdAtIso: nowIso,
        linkedInboxItemId: inboxId,
        status: "active",
        factors: parsed.heuristicRiskIndicators,
      };
      nextAlerts.unshift(createdAlert);
    }

    return {
      nextState: {
        ...state,
        inboxItems: [item, ...(state.inboxItems ?? [])],
        securityAlerts: nextAlerts,
      },
      inboxItem: item,
      parsed,
      createdAlert,
      wasIdempotentReplay: false,
    };
  }

  const effectiveDateIso =
    parsed.transactionDateIso ?? state.config.referenceDateIso;
  const amountPaise = parsed.amountPaise ?? 0;
  const direction = parsed.direction ?? "debit";
  const merchantDisplay = parsed.merchantOrCounterparty ?? "Unknown Counterparty";
  const merchNorm =
    parsed.normalizedMerchant || normalizeMerchantKey(merchantDisplay);

  // Case 3: ALL Incoming Credits & Salaries -> Hold in `pending_verification`!
  // Unverified credit messages MUST NEVER increase available spending capacity or balances automatically!
  if (direction === "credit") {
    // Check if an already-verified/imported transaction in the ledger already matches this credit!
    const strongRef = (parsed.upiReference || parsed.bankReference || "").trim();
    const existingVerifiedCredit = state.transactions.find((t) => {
      if (t.kind !== "income" && t.kind !== "refund" && t.kind !== "internal_transfer") {
        return false;
      }
      const existingRef = (t.upiReference || t.transactionReference || "").trim();
      if (strongRef.length >= 6 && existingRef.toLowerCase() === strongRef.toLowerCase()) {
        return true;
      }
      return false;
    });

    if (existingVerifiedCredit && !parsed.hasRefundPressureLanguage) {
      const ev: TransactionSupportingEvidence = {
        id: `ev-${idempotencyKey}`,
        canonicalTransactionId: existingVerifiedCredit.id,
        sourceKind: parsed.detectedSourceKind,
        sourceReliability: getSourceReliability(parsed.detectedSourceKind),
        institutionName: parsed.institutionName,
        maskedAccount: parsed.maskedAccount,
        extractedDateIso: parsed.transactionDateIso,
        extractedTime: parsed.transactionTime,
        hasExplicitTime: parsed.hasExplicitTime,
        notificationDeliveredAtIso,
        importedAtIso: nowIso,
        amountPaise,
        direction: "credit",
        merchantOrSender: merchantDisplay,
        upiId: parsed.upiId,
        upiReference: parsed.upiReference,
        bankReference: parsed.bankReference,
        runningBalancePaise: parsed.runningBalancePaise,
        sanitizedSummary: parsed.sanitizedSummary,
      };

      const nextTxns = state.transactions.map((t) =>
        t.id === existingVerifiedCredit.id
          ? {
              ...t,
              verificationStatus: "corroborated" as const,
              supportingEvidenceCount: (t.supportingEvidenceCount ?? 1) + 1,
              updatedAtIso: nowIso,
            }
          : t
      );

      const mergedItem: FinancialInboxItem = {
        id: inboxId,
        createdAtIso: nowIso,
        sourceKind: parsed.detectedSourceKind,
        classification: parsed.classification,
        creditSubtype: parsed.creditSubtype,
        institutionName: parsed.institutionName,
        targetAccountId: resolvedAccountId,
        maskedAccount: parsed.maskedAccount,
        direction: "credit",
        amountPaise,
        transactionDateIso: effectiveDateIso,
        transactionTime: parsed.transactionTime,
        hasExplicitTime: parsed.hasExplicitTime,
        merchantOrCounterparty: merchantDisplay,
        upiId: parsed.upiId,
        upiReference: parsed.upiReference,
        bankReference: parsed.bankReference,
        paymentMode: parsed.paymentMode,
        detailedCategory: parsed.detailedCategory,
        spendingPurpose: parsed.spendingPurpose,
        verificationStatus: "corroborated",
        resolutionStatus: "merged_into_ledger",
        linkedTransactionId: existingVerifiedCredit.id,
        reconciliationExplanation: `Corroborated with existing verified credit (${existingVerifiedCredit.merchant}) — zero duplicate balance addition.`,
        riskTier: "low",
        riskScore: 0,
        riskIndicators: [],
        sanitizedSummary: parsed.sanitizedSummary,
      };

      return {
        nextState: {
          ...state,
          transactions: nextTxns,
          transactionEvidence: [ev, ...(state.transactionEvidence ?? [])],
          inboxItems: [mergedItem, ...(state.inboxItems ?? [])],
        },
        inboxItem: mergedItem,
        parsed,
        createdEvidence: ev,
        wasIdempotentReplay: false,
      };
    }

    const isFakeCreditSuspect = parsed.hasRefundPressureLanguage;
    const pendingCreditItem: FinancialInboxItem = {
      id: inboxId,
      createdAtIso: nowIso,
      sourceKind: parsed.detectedSourceKind,
      classification: parsed.classification,
      creditSubtype: parsed.creditSubtype,
      institutionName: parsed.institutionName,
      targetAccountId: resolvedAccountId,
      maskedAccount: parsed.maskedAccount,
      direction: "credit",
      amountPaise,
      transactionDateIso: effectiveDateIso,
      transactionTime: parsed.transactionTime,
      hasExplicitTime: parsed.hasExplicitTime,
      merchantOrCounterparty: merchantDisplay,
      upiId: parsed.upiId,
      upiReference: parsed.upiReference,
      bankReference: parsed.bankReference,
      paymentMode: parsed.paymentMode,
      detailedCategory: parsed.detailedCategory,
      spendingPurpose: parsed.spendingPurpose,
      verificationStatus: "pending_verification",
      resolutionStatus: isFakeCreditSuspect
        ? "security_quarantined"
        : "pending_credit_confirmation",
      reconciliationExplanation: isFakeCreditSuspect
        ? "Payment not verified in your ledger, and urgent refund-request language was detected. Balance NOT increased — check your official bank app before returning any money."
        : parsed.creditSubtype === "salary"
          ? `Detected ${formatINR(amountPaise)} salary credit notification. Held in Pending Verification so unverified SMS texts never inflate your Safe-to-Spend automatically. Click "Confirm Salary" after checking your bank app.`
          : `Unverified ${formatINR(amountPaise)} credit held in Pending Verification. Confirm after checking your bank balance to update your ledger.`,
      riskTier: isFakeCreditSuspect ? "high" : "low",
      riskScore: isFakeCreditSuspect ? 88 : 0,
      riskIndicators: parsed.heuristicRiskIndicators,
      sanitizedSummary: parsed.sanitizedSummary,
    };

    const nextAlerts = [...(state.securityAlerts ?? [])];
    let createdAlert: SecurityAlertNotification | undefined;
    if (isFakeCreditSuspect) {
      createdAlert = {
        id: `sec-alert-${inboxId}`,
        category: "unverified_payment_claim",
        severity: "high",
        title: `Unverified ${formatINR(amountPaise)} Credit & Refund Request`,
        description:
          "Payment not verified in your FinGuard ledger. Never return money based on an SMS or screenshot—verify inside your official banking app first.",
        createdAtIso: nowIso,
        linkedInboxItemId: inboxId,
        status: "active",
        factors: parsed.heuristicRiskIndicators,
      };
      nextAlerts.unshift(createdAlert);
    }

    return {
      nextState: {
        ...state,
        inboxItems: [pendingCreditItem, ...(state.inboxItems ?? [])],
        securityAlerts: nextAlerts,
      },
      inboxItem: pendingCreditItem,
      parsed,
      createdAlert,
      wasIdempotentReplay: false,
    };
  }

  // ==================== CASE 4: OUTGOING DEBIT — MULTI-SOURCE RECONCILIATION ====================
  const existingEvidences = state.transactionEvidence ?? [];
  const strongRef = (parsed.upiReference || parsed.bankReference || "").trim();

  let matchedCanonicalTxn: Transaction | undefined;
  let conflictingTxn: Transaction | undefined;
  let ambiguousCandidateTxn: Transaction | undefined;

  for (const t of state.transactions) {
    const tIsDebit = t.kind !== "income" && t.kind !== "refund";
    if (!tIsDebit) continue;

    // Account match check (if both specify an account)
    if (
      resolvedAccountId &&
      t.sourceAccountId &&
      t.sourceAccountId !== resolvedAccountId &&
      t.destinationAccountId !== resolvedAccountId
    ) {
      continue;
    }

    const tRef = (t.upiReference || t.transactionReference || "").trim();

    // 4A. Strong Reference Match (UPI RRN / UTR / Bank Ref)
    if (strongRef.length >= 6 && tRef.length >= 6 && strongRef.toLowerCase() === tRef.toLowerCase()) {
      if (t.amountPaise === amountPaise) {
        matchedCanonicalTxn = t;
        break;
      } else {
        conflictingTxn = t;
        break;
      }
    }

    // 4B. Cross-Source Proximity Match (different source channels within proximityWindowSeconds!)
    // CRITICAL RULE: Never merge on amount + time alone! Merchant identity must be non-generic and match.
    const tDateIso = t.transactionDateIso ?? t.timestampIso.slice(0, 10);
    if (tDateIso === effectiveDateIso && t.amountPaise === amountPaise) {
      const tMerchNorm = t.normalizedMerchant || normalizeMerchantKey(t.merchant);
      const isNonGenericMerchant =
        merchNorm.length >= 3 &&
        tMerchNorm.length >= 3 &&
        merchNorm !== "unknown counterparty" &&
        tMerchNorm !== "unknown counterparty";

      const merchantMatches =
        isNonGenericMerchant &&
        (tMerchNorm === merchNorm ||
          (tMerchNorm.length >= 4 && merchNorm.includes(tMerchNorm)) ||
          (merchNorm.length >= 4 && tMerchNorm.includes(merchNorm)));

      if (!merchantMatches) continue;

      // Determine which source channels already support `t`
      const tSources = new Set<string>(
        existingEvidences
          .filter((e) => e.canonicalTransactionId === t.id)
          .map((e) => e.sourceKind)
      );
      if (t.importSource) tSources.add(t.importSource);

      const isDistinctSourceChannel = !tSources.has(parsed.detectedSourceKind);

      // If both have explicit timestamps, check time proximity AND ensure neither has a contradicting reference
      const hasContradictingRefs =
        strongRef.length >= 6 &&
        tRef.length >= 6 &&
        strongRef.toLowerCase() !== tRef.toLowerCase();

      if (hasContradictingRefs) continue;

      const candSecs = parseTimeSecondsOnDate(
        effectiveDateIso,
        parsed.transactionTime,
        parsed.hasExplicitTime
      );
      const txnSecs = parseTimeSecondsOnDate(
        tDateIso,
        t.transactionTime,
        t.hasExplicitTime
      );

      if (
        isDistinctSourceChannel &&
        candSecs !== null &&
        txnSecs !== null &&
        Math.abs(candSecs - txnSecs) <= proximityWindowSeconds
      ) {
        matchedCanonicalTxn = t;
        break;
      }

      // If different channel on same date + merchant + amount WITHOUT explicit timestamps -> send to manual review!
      if (isDistinctSourceChannel && (candSecs === null || txnSecs === null)) {
        ambiguousCandidateTxn = t;
      }
    }
  }

  // Handle Conflicting Evidence (same ref, different rupee amount!)
  if (conflictingTxn) {
    const conflictItem: FinancialInboxItem = {
      id: inboxId,
      createdAtIso: nowIso,
      sourceKind: parsed.detectedSourceKind,
      classification: parsed.classification,
      institutionName: parsed.institutionName,
      targetAccountId: resolvedAccountId,
      maskedAccount: parsed.maskedAccount,
      direction: "debit",
      amountPaise,
      transactionDateIso: effectiveDateIso,
      transactionTime: parsed.transactionTime,
      hasExplicitTime: parsed.hasExplicitTime,
      merchantOrCounterparty: merchantDisplay,
      upiId: parsed.upiId,
      upiReference: parsed.upiReference,
      bankReference: parsed.bankReference,
      paymentMode: parsed.paymentMode,
      detailedCategory: parsed.detailedCategory,
      spendingPurpose: parsed.spendingPurpose,
      verificationStatus: "conflicting_evidence",
      resolutionStatus: "needs_review",
      candidateMatchTransactionId: conflictingTxn.id,
      reconciliationExplanation: `Conflicting evidence: Reference ${strongRef} matches an existing record of ${formatINR(conflictingTxn.amountPaise)}, whereas this message reports ${formatINR(amountPaise)}. Routed for manual review.`,
      riskTier: "review_recommended",
      riskScore: 55,
      riskIndicators: ["Conflicting transaction amount for identical reference ID"],
      sanitizedSummary: parsed.sanitizedSummary,
    };

    const nextTxns = state.transactions.map((t) =>
      t.id === conflictingTxn.id
        ? { ...t, verificationStatus: "conflicting_evidence" as const, updatedAtIso: nowIso }
        : t
    );

    return {
      nextState: {
        ...state,
        transactions: nextTxns,
        inboxItems: [conflictItem, ...(state.inboxItems ?? [])],
      },
      inboxItem: conflictItem,
      parsed,
      wasIdempotentReplay: false,
    };
  }

  // Handle Automatic Multi-Source Corroboration Merge (ZERO double deduction!)
  if (matchedCanonicalTxn) {
    const ev: TransactionSupportingEvidence = {
      id: `ev-${idempotencyKey}`,
      canonicalTransactionId: matchedCanonicalTxn.id,
      sourceKind: parsed.detectedSourceKind,
      sourceReliability: getSourceReliability(parsed.detectedSourceKind),
      institutionName: parsed.institutionName,
      maskedAccount: parsed.maskedAccount,
      extractedDateIso: effectiveDateIso,
      extractedTime: parsed.transactionTime,
      hasExplicitTime: parsed.hasExplicitTime,
      notificationDeliveredAtIso,
      importedAtIso: nowIso,
      amountPaise,
      direction: "debit",
      merchantOrSender: merchantDisplay,
      upiId: parsed.upiId,
      upiReference: parsed.upiReference,
      bankReference: parsed.bankReference,
      runningBalancePaise: parsed.runningBalancePaise,
      sanitizedSummary: parsed.sanitizedSummary,
    };

    const prevCount = matchedCanonicalTxn.supportingEvidenceCount ?? 1;
    const nextCount = prevCount + 1;

    const nextTxns = state.transactions.map((t) =>
      t.id === matchedCanonicalTxn.id
        ? {
            ...t,
            upiReference: t.upiReference ?? parsed.upiReference,
            transactionReference: t.transactionReference ?? parsed.bankReference,
            runningBalancePaise: t.runningBalancePaise ?? parsed.runningBalancePaise,
            verificationStatus: "corroborated" as const,
            supportingEvidenceCount: nextCount,
            updatedAtIso: nowIso,
          }
        : t
    );

    const mergedItem: FinancialInboxItem = {
      id: inboxId,
      createdAtIso: nowIso,
      sourceKind: parsed.detectedSourceKind,
      classification: parsed.classification,
      institutionName: parsed.institutionName,
      targetAccountId: resolvedAccountId,
      maskedAccount: parsed.maskedAccount,
      direction: "debit",
      amountPaise,
      transactionDateIso: effectiveDateIso,
      transactionTime: parsed.transactionTime,
      hasExplicitTime: parsed.hasExplicitTime,
      merchantOrCounterparty: merchantDisplay,
      upiId: parsed.upiId,
      upiReference: parsed.upiReference,
      bankReference: parsed.bankReference,
      paymentMode: parsed.paymentMode,
      detailedCategory: parsed.detailedCategory,
      spendingPurpose: parsed.spendingPurpose,
      verificationStatus: "corroborated",
      resolutionStatus: "merged_into_ledger",
      linkedTransactionId: matchedCanonicalTxn.id,
      reconciliationExplanation: `Corroborated with canonical transaction (${matchedCanonicalTxn.merchant}, ${formatINR(amountPaise)}) — ${nextCount} supporting sources linked, deducted only once.`,
      riskTier: "low",
      riskScore: 0,
      riskIndicators: [],
      sanitizedSummary: parsed.sanitizedSummary,
    };

    return {
      nextState: {
        ...state,
        transactions: nextTxns,
        transactionEvidence: [ev, ...existingEvidences],
        inboxItems: [mergedItem, ...(state.inboxItems ?? [])],
      },
      inboxItem: mergedItem,
      parsed,
      createdEvidence: ev,
      wasIdempotentReplay: false,
    };
  }

  // Handle Ambiguous Cross-Source Candidate (missing timestamps & missing refs) -> Send to Manual Review!
  if (ambiguousCandidateTxn) {
    const reviewItem: FinancialInboxItem = {
      id: inboxId,
      createdAtIso: nowIso,
      sourceKind: parsed.detectedSourceKind,
      classification: parsed.classification,
      institutionName: parsed.institutionName,
      targetAccountId: resolvedAccountId,
      maskedAccount: parsed.maskedAccount,
      direction: "debit",
      amountPaise,
      transactionDateIso: effectiveDateIso,
      transactionTime: parsed.transactionTime,
      hasExplicitTime: parsed.hasExplicitTime,
      merchantOrCounterparty: merchantDisplay,
      upiId: parsed.upiId,
      upiReference: parsed.upiReference,
      bankReference: parsed.bankReference,
      paymentMode: parsed.paymentMode,
      detailedCategory: parsed.detailedCategory,
      spendingPurpose: parsed.spendingPurpose,
      verificationStatus: "pending_verification",
      resolutionStatus: "needs_review",
      candidateMatchTransactionId: ambiguousCandidateTxn.id,
      reconciliationExplanation: `Possible match with existing ${formatINR(amountPaise)} ${ambiguousCandidateTxn.merchant} entry on ${effectiveDateIso}, but reference/timestamp evidence is incomplete. Confirm whether to merge or record separately.`,
      riskTier: "low",
      riskScore: 0,
      riskIndicators: [],
      sanitizedSummary: parsed.sanitizedSummary,
    };

    return {
      nextState: {
        ...state,
        inboxItems: [reviewItem, ...(state.inboxItems ?? [])],
      },
      inboxItem: reviewItem,
      parsed,
      wasIdempotentReplay: false,
    };
  }

  // Case 5: Brand-New Canonical Outgoing Transaction!
  const adaptiveRisk = evaluateAdaptiveTransactionRisk({
    candidate: {
      direction: "debit",
      amountPaise,
      merchant: merchantDisplay,
      normalizedMerchant: merchNorm,
      transactionDateIso: effectiveDateIso,
      transactionTime: parsed.transactionTime,
      hasExplicitTime: parsed.hasExplicitTime,
      paymentMode: parsed.paymentMode,
      currency: "INR",
      detailedCategory: parsed.detailedCategory,
    },
    existingTransactions: state.transactions,
    preferences: state.securityPreferences ?? DEFAULT_SECURITY_PREFERENCES,
  });

  const detCat = parsed.detailedCategory ?? "other";
  const purp = parsed.spendingPurpose ?? "discretionary";
  const mapped = mapDetailedCategoryToLedger(detCat, purp);

  const isInternalTransfer =
    parsed.classification === "bank_transfer" &&
    parsed.paymentMode === "INTERNAL_TRANSFER";
  const isAtm = parsed.classification === "atm_withdrawal";
  const isCcRepay = parsed.classification === "credit_card_repayment";

  const matchedObligation = state.obligations.find((ob) => {
    const unpaid = ob.allocatedPaise - ob.paidPaise;
    if (unpaid <= 0) return false;
    const obNorm = normalizeMerchantKey(`${ob.title} ${ob.payeeLabel}`);
    return (
      (merchNorm.length >= 4 && obNorm.includes(merchNorm)) ||
      ((detCat === "rent" && ob.category === "rent") ||
        (detCat === "loan_emi" && ob.category === "loan_emi")) &&
        Math.abs(ob.allocatedPaise - amountPaise) <= ob.allocatedPaise * 0.05
    );
  });

  const txnKind: Transaction["kind"] = isInternalTransfer
    ? "internal_transfer"
    : isAtm
      ? "atm_withdrawal"
      : isCcRepay
        ? "credit_card_repayment"
        : matchedObligation
          ? "obligation_payment"
          : "expense";

  const newTxnId = `txn-inb-${idempotencyKey}`;
  const timestampIso =
    parsed.hasExplicitTime && parsed.transactionTime
      ? `${effectiveDateIso}T${parsed.transactionTime}+05:30`
      : effectiveDateIso;

  // Determine secondary account if internal self-transfer
  const secondaryAccount = isInternalTransfer
    ? state.accounts.find(
        (a) => a.id !== resolvedAccountId && a.accountType !== "cash_wallet"
      )
    : undefined;
  const cashWallet = state.accounts.find((a) => a.accountType === "cash_wallet");

  const newTxn: Transaction = {
    id: newTxnId,
    timestampIso,
    transactionDateIso: effectiveDateIso,
    transactionTime: parsed.hasExplicitTime ? parsed.transactionTime : undefined,
    hasExplicitTime: parsed.hasExplicitTime,
    importedAtIso: nowIso,
    cycleMonth: effectiveDateIso.slice(0, 7),
    merchant: merchantDisplay,
    normalizedMerchant: merchNorm,
    description: parsed.sanitizedSummary,
    amountPaise,
    kind: txnKind,
    paymentMode: parsed.paymentMode ?? "UPI",
    category: mapped.category,
    detailedCategory: detCat,
    spendingPurpose: purp,
    classification: mapped.classification,
    sourceAccountId: resolvedAccountId,
    destinationAccountId: isInternalTransfer
      ? secondaryAccount?.id
      : isAtm && state.config.cashTrackingEnabled
        ? cashWallet?.id
        : undefined,
    linkedObligationId: matchedObligation?.id,
    runningBalancePaise: parsed.runningBalancePaise,
    transactionReference: parsed.bankReference,
    upiReference: parsed.upiReference,
    currency: "INR",
    transactionStatus: "completed",
    importSource: mapInboxSourceToTxnImportSource(parsed.detectedSourceKind),
    verificationStatus: "detected",
    supportingEvidenceCount: 1,
    riskScore: adaptiveRisk.riskScore > 0 ? adaptiveRisk.riskScore : undefined,
    riskTier: adaptiveRisk.riskTier,
    riskFactors:
      adaptiveRisk.riskFactors.length > 0 ? adaptiveRisk.riskFactors : undefined,
    riskExplanation:
      adaptiveRisk.riskFactors.length > 0
        ? adaptiveRisk.riskFactors.join(" · ")
        : undefined,
    riskStatus: adaptiveRisk.riskTier !== "low" ? "flagged_review" : "normal",
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  const initialEvidence: TransactionSupportingEvidence = {
    id: `ev-${idempotencyKey}`,
    canonicalTransactionId: newTxnId,
    sourceKind: parsed.detectedSourceKind,
    sourceReliability: getSourceReliability(parsed.detectedSourceKind),
    institutionName: parsed.institutionName,
    maskedAccount: parsed.maskedAccount,
    extractedDateIso: effectiveDateIso,
    extractedTime: parsed.transactionTime,
    hasExplicitTime: parsed.hasExplicitTime,
    notificationDeliveredAtIso,
    importedAtIso: nowIso,
    amountPaise,
    direction: "debit",
    merchantOrSender: merchantDisplay,
    upiId: parsed.upiId,
    upiReference: parsed.upiReference,
    bankReference: parsed.bankReference,
    runningBalancePaise: parsed.runningBalancePaise,
    sanitizedSummary: parsed.sanitizedSummary,
  };

  // Update live account & obligation balances once
  const nextAccounts = state.accounts.map((acc) => {
    if (acc.id === resolvedAccountId) {
      return { ...acc, balancePaise: acc.balancePaise - amountPaise };
    }
    if (isInternalTransfer && secondaryAccount && acc.id === secondaryAccount.id) {
      return { ...acc, balancePaise: acc.balancePaise + amountPaise };
    }
    if (isAtm && state.config.cashTrackingEnabled && cashWallet && acc.id === cashWallet.id) {
      return { ...acc, balancePaise: acc.balancePaise + amountPaise };
    }
    return acc;
  });

  const nextObligations = state.obligations.map((ob) =>
    matchedObligation && ob.id === matchedObligation.id
      ? { ...ob, paidPaise: ob.paidPaise + amountPaise }
      : ob
  );

  // Settle matching credit card statement/unbilled balance on credit_card_repayment so expenses are NEVER duplicated!
  const nextCreditCards = isCcRepay
    ? state.creditCards.map((cc, idx) => {
        const targetCardId =
          matchedObligation?.linkedCreditCardId ?? state.creditCards[0]?.id;
        if (cc.id !== targetCardId && idx !== 0) return cc;
        if (cc.id !== targetCardId) return cc;
        const settledStmt = Math.min(cc.statementDuePaise, amountPaise);
        const rem = amountPaise - settledStmt;
        return {
          ...cc,
          statementDuePaise: cc.statementDuePaise - settledStmt,
          unbilledSpendsPaise:
            rem > 0
              ? Math.max(0, cc.unbilledSpendsPaise - rem)
              : cc.unbilledSpendsPaise,
        };
      })
    : state.creditCards;

  const createdInboxItem: FinancialInboxItem = {
    id: inboxId,
    createdAtIso: nowIso,
    sourceKind: parsed.detectedSourceKind,
    classification: parsed.classification,
    institutionName: parsed.institutionName,
    targetAccountId: resolvedAccountId,
    maskedAccount: parsed.maskedAccount,
    direction: "debit",
    amountPaise,
    transactionDateIso: effectiveDateIso,
    transactionTime: parsed.transactionTime,
    hasExplicitTime: parsed.hasExplicitTime,
    merchantOrCounterparty: merchantDisplay,
    upiId: parsed.upiId,
    upiReference: parsed.upiReference,
    bankReference: parsed.bankReference,
    paymentMode: parsed.paymentMode,
    detailedCategory: detCat,
    spendingPurpose: purp,
    verificationStatus: "detected",
    resolutionStatus: "recorded_new_transaction",
    linkedTransactionId: newTxnId,
    reconciliationExplanation:
      "Recorded as canonical transaction (1 supporting source).",
    riskTier: adaptiveRisk.riskTier,
    riskScore: adaptiveRisk.riskScore,
    riskIndicators: adaptiveRisk.riskFactors,
    sanitizedSummary: parsed.sanitizedSummary,
  };

  const nextAlerts = [...(state.securityAlerts ?? [])];
  let createdAlert: SecurityAlertNotification | undefined;
  if (adaptiveRisk.riskTier !== "low") {
    createdAlert = {
      id: `sec-alert-${newTxnId}`,
      category:
        adaptiveRisk.riskTier === "high"
          ? "high_risk_payment"
          : "unusual_expense",
      severity: adaptiveRisk.riskTier === "high" ? "high" : "warning",
      title: `${adaptiveRisk.riskTier === "high" ? "High-Risk" : "Unusual"} Payment Flagged (${formatINR(amountPaise)})`,
      description: adaptiveRisk.riskFactors.join(" · "),
      createdAtIso: nowIso,
      linkedTransactionId: newTxnId,
      linkedInboxItemId: inboxId,
      supportingEvidenceCount: 1,
      status: "active",
      factors: adaptiveRisk.riskFactors,
    };
    nextAlerts.unshift(createdAlert);
  }

  return {
    nextState: {
      ...state,
      accounts: nextAccounts,
      creditCards: nextCreditCards,
      obligations: nextObligations,
      transactions: [newTxn, ...state.transactions],
      transactionEvidence: [initialEvidence, ...existingEvidences],
      inboxItems: [createdInboxItem, ...(state.inboxItems ?? [])],
      securityAlerts: nextAlerts,
    },
    inboxItem: createdInboxItem,
    parsed,
    createdEvidence: initialEvidence,
    createdAlert,
    wasIdempotentReplay: false,
  };
}

/**
 * Explicitly confirms a pending incoming credit or salary notification after the user
 * verifies it in their bank app:
 * - Idempotent: confirming an already-confirmed item is a no-op.
 * - Updates account balance ONCE.
 * - Reconciles refunds/reversals with original expenses (`verificationStatus: "reversed"`).
 * - When `creditSubtype === "salary"`, starts/updates the salary cycle and Safe-to-Spend!
 */
export function confirmPendingInboxCredit(
  state: FinancialLedgerState,
  inboxItemId: string,
  options: {
    alreadyIncludedInOnboardingBalance?: boolean;
  } = {}
): FinancialLedgerState {
  const item = (state.inboxItems ?? []).find((i) => i.id === inboxItemId);
  if (!item || item.direction !== "credit" || !item.amountPaise) {
    return state;
  }
  if (
    item.resolutionStatus === "recorded_new_transaction" ||
    item.resolutionStatus === "merged_into_ledger"
  ) {
    // Already confirmed — prevent double counting!
    return state;
  }

  const nowIso = new Date().toISOString();
  const amountPaise = item.amountPaise;
  const dateIso = item.transactionDateIso ?? state.config.referenceDateIso;
  const cycleMonth = dateIso.slice(0, 7);
  const targetAccId =
    item.creditSubtype === "salary"
      ? state.config.primarySalaryAccountId || item.targetAccountId
      : item.targetAccountId || state.config.primarySalaryAccountId;

  const isInternal = item.creditSubtype === "internal_account_transfer";
  const isRefund =
    item.creditSubtype === "refund" ||
    item.classification === "refund" ||
    item.classification === "reversal";
  const isSalary = item.creditSubtype === "salary";

  // Check whether salary for `cycleMonth` (or a newer cycle) has ALREADY been processed!
  const existingCycleSalaryTxn = isSalary
    ? state.transactions.find(
        (t) =>
          t.kind === "income" &&
          t.category === "salary" &&
          t.cycleMonth === cycleMonth &&
          t.verificationStatus !== "reversed"
      )
    : undefined;

  const salaryAlreadyReflectedForCycle =
    isSalary &&
    !options.alreadyIncludedInOnboardingBalance &&
    (Boolean(existingCycleSalaryTxn) ||
      state.config.salaryReceivedForCycleMonth === cycleMonth ||
      cycleMonth < state.config.activeCycleMonth);

  // Prevent duplicate salary processing within an already-funded cycle!
  if (salaryAlreadyReflectedForCycle) {
    const nextInboxDup = (state.inboxItems ?? []).map((i) =>
      i.id === inboxItemId
        ? {
            ...i,
            verificationStatus: "corroborated" as const,
            resolutionStatus: "merged_into_ledger" as const,
            linkedTransactionId: existingCycleSalaryTxn?.id,
            reconciliationExplanation: `Salary for cycle ${cycleMonth} is already reflected in your account balance — corroborated without duplicate balance or Safe-to-Spend inflation.`,
          }
        : i
    );

    const nextTxnsDup = existingCycleSalaryTxn
      ? state.transactions.map((t) =>
          t.id === existingCycleSalaryTxn.id
            ? {
                ...t,
                verificationStatus: "corroborated" as const,
                supportingEvidenceCount: (t.supportingEvidenceCount ?? 1) + 1,
                updatedAtIso: nowIso,
              }
            : t
        )
      : state.transactions;

    return {
      ...state,
      transactions: nextTxnsDup,
      inboxItems: nextInboxDup,
    };
  }

  // Reconcile refund against matching original expense if present
  let matchedOriginalExpense: Transaction | undefined;
  if (isRefund) {
    const cleanedRefundMerchant = item.merchantOrCounterparty
      .replace(/\b(refund|order|return|reversal|cancelled|credit)\b/gi, " ")
      .trim();
    const merchNorm = normalizeMerchantKey(
      cleanedRefundMerchant || item.merchantOrCounterparty
    );
    matchedOriginalExpense = state.transactions.find((t) => {
      if (t.kind !== "expense") return false;
      const tNorm = t.normalizedMerchant || normalizeMerchantKey(t.merchant);
      return (
        merchNorm.length >= 3 &&
        (tNorm === merchNorm ||
          tNorm.includes(merchNorm) ||
          merchNorm.includes(tNorm)) &&
        t.amountPaise >= amountPaise
      );
    });
  }

  const txnId = `txn-cr-${item.id}`;
  const timestampIso =
    item.hasExplicitTime && item.transactionTime
      ? `${dateIso}T${item.transactionTime}+05:30`
      : dateIso;

  const createdCreditTxn: Transaction = {
    id: txnId,
    timestampIso,
    transactionDateIso: dateIso,
    transactionTime: item.hasExplicitTime ? item.transactionTime : undefined,
    hasExplicitTime: item.hasExplicitTime,
    importedAtIso: nowIso,
    cycleMonth,
    merchant: item.merchantOrCounterparty,
    normalizedMerchant: normalizeMerchantKey(item.merchantOrCounterparty),
    description: item.sanitizedSummary,
    amountPaise,
    kind: isInternal
      ? "internal_transfer"
      : isRefund
        ? "refund"
        : "income",
    paymentMode: item.paymentMode ?? "NEFT",
    category: isInternal
      ? "internal_transfer"
      : isRefund
        ? "refund"
        : "salary",
    detailedCategory: isInternal
      ? "bank_transfer"
      : isRefund
        ? "refund"
        : isSalary
          ? "salary"
          : item.creditSubtype === "freelance_income"
            ? "freelance_income"
            : item.creditSubtype === "business_income"
              ? "business_income"
              : "other",
    spendingPurpose: isInternal ? "internal_transfer" : "essential",
    classification: isInternal ? "savings_transfer" : "income_inflow",
    sourceAccountId: targetAccId,
    upiReference: item.upiReference,
    transactionReference: item.bankReference,
    isHistoricalReconciled: Boolean(options.alreadyIncludedInOnboardingBalance),
    verificationStatus: "user_confirmed",
    supportingEvidenceCount: 1,
    reconciledWithTransactionId: matchedOriginalExpense?.id,
    riskStatus: "normal",
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  const nextTransactions = [
    createdCreditTxn,
    ...state.transactions.map((t) => {
      if (matchedOriginalExpense && t.id === matchedOriginalExpense.id) {
        const nextRefunded = (t.refundedAmountPaise ?? 0) + amountPaise;
        return {
          ...t,
          refundedAmountPaise: nextRefunded,
          verificationStatus:
            nextRefunded >= t.amountPaise
              ? ("reversed" as const)
              : t.verificationStatus,
          updatedAtIso: nowIso,
        };
      }
      return t;
    }),
  ];

  // Update balance ONCE (unless user explicitly marked it as already included in onboarding balance, or internal transfer)
  const nextAccounts = state.accounts.map((acc) => {
    if (options.alreadyIncludedInOnboardingBalance || isInternal) {
      return acc;
    }
    if (acc.id === targetAccId) {
      return { ...acc, balancePaise: acc.balancePaise + amountPaise };
    }
    return acc;
  });

  // Update salary cycle & reservations accurately when confirmed salary arrives!
  let nextConfig = { ...state.config };
  let nextObligations = state.obligations;

  if (isSalary && !options.alreadyIncludedInOnboardingBalance) {
    const isNewCycleMonth = cycleMonth > state.config.activeCycleMonth;
    const [yr = 2027, mo = 1] = cycleMonth.split("-").map(Number);
    const creditDay = Math.min(28, Math.max(1, state.config.salaryCreditDay || 1));
    const nextPayDate = new Date(Date.UTC(yr, mo, creditDay))
      .toISOString()
      .slice(0, 10);

    if (isNewCycleMonth) {
      // 1. Evaluate ending cycle BEFORE adding the new salary so we lock funded prior-cycle savings into Protected Savings
      const priorBreakdown = calculateSafeToSpend(state);
      const prevGoalRemaining = Math.max(
        0,
        state.config.monthlySavingsGoalPaise -
          state.config.savedTowardsGoalThisCyclePaise
      );
      const fundedPriorGoalPaise =
        priorBreakdown.safeToSpendPaise >= 0
          ? prevGoalRemaining
          : Math.max(0, prevGoalRemaining + priorBreakdown.safeToSpendPaise);

      // 2. Carry forward unpaid obligations from the ending cycle AND reserve new cycle recurring obligations ONCE
      nextObligations = state.obligations
        .map((ob) => {
          const unpaidArrears = Math.max(0, ob.allocatedPaise - ob.paidPaise);
          const baseline = ob.monthlyBaselinePaise ?? ob.allocatedPaise;
          const origDay = Number(ob.dueDateIso.slice(8, 10)) || 25;
          const maxDayInMonth = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
          const clampedDay = String(
            Math.min(Math.max(1, origDay), maxDayInMonth)
          ).padStart(2, "0");

          if (ob.isRecurringMonthly) {
            return {
              ...ob,
              monthlyBaselinePaise: baseline,
              allocatedPaise: unpaidArrears + baseline,
              paidPaise: 0,
              dueDateIso: `${cycleMonth}-${clampedDay}`,
              updatedAtIso: nowIso,
            };
          }

          return {
            ...ob,
            monthlyBaselinePaise: baseline,
            allocatedPaise: unpaidArrears,
            paidPaise: 0,
            updatedAtIso: nowIso,
          };
        });

      nextConfig = {
        ...state.config,
        monthlyNetSalaryPaise: amountPaise,
        activeCycleMonth: cycleMonth,
        salaryReceivedForCycleMonth: cycleMonth,
        protectedSavingsPaise:
          state.config.protectedSavingsPaise + fundedPriorGoalPaise,
        savedTowardsGoalThisCyclePaise: 0,
        referenceDateIso:
          dateIso > state.config.referenceDateIso
            ? dateIso
            : state.config.referenceDateIso,
        nextSalaryDateIso: nextPayDate,
      };
    } else {
      // Same-cycle first salary credit: obligations & monthly savings goal are ALREADY reserved for activeCycleMonth!
      // Do NOT blindly subtract or duplicate them again.
      nextConfig = {
        ...state.config,
        monthlyNetSalaryPaise: amountPaise,
        salaryReceivedForCycleMonth: cycleMonth,
        referenceDateIso:
          dateIso > state.config.referenceDateIso
            ? dateIso
            : state.config.referenceDateIso,
        nextSalaryDateIso:
          nextPayDate > dateIso ? nextPayDate : state.config.nextSalaryDateIso,
      };
    }
  }

  const nextInbox = (state.inboxItems ?? []).map((i) =>
    i.id === inboxItemId
      ? {
          ...i,
          verificationStatus: "user_confirmed" as const,
          resolutionStatus: "recorded_new_transaction" as const,
          linkedTransactionId: txnId,
          reconciliationExplanation: options.alreadyIncludedInOnboardingBalance
            ? "Confirmed for income analytics without modifying current balance (already included in balance)."
            : isSalary
              ? `Confirmed ${formatINR(amountPaise)} salary credit — account balance, monthly cycle, and Safe-to-Spend updated once.`
              : isRefund && matchedOriginalExpense
                ? `Confirmed ${formatINR(amountPaise)} refund reconciled against ${matchedOriginalExpense.merchant}.`
                : `Confirmed ${formatINR(amountPaise)} credit added to account balance once.`,
        }
      : i
  );

  const nextAlerts = [...(state.securityAlerts ?? [])];
  if (isSalary) {
    nextAlerts.unshift({
      id: `sec-salary-${txnId}`,
      category: "salary_received",
      severity: "info",
      title: `Salary Confirmed: ${formatINR(amountPaise)}`,
      description:
        "Primary salary credit verified, obligations & savings virtually reserved, and daily spending allowance refreshed.",
      createdAtIso: nowIso,
      linkedTransactionId: txnId,
      status: "active",
      factors: ["User-confirmed salary inflow"],
    });
  }

  return {
    ...state,
    config: nextConfig,
    accounts: nextAccounts,
    obligations: nextObligations,
    transactions: nextTransactions,
    inboxItems: nextInbox,
    securityAlerts: nextAlerts,
  };
}

/**
 * Allows a user to unmerge / split a supporting evidence record out into its own
 * standalone transaction if two distinct payments were ever merged.
 */
export function splitSupportingEvidenceToNewTransaction(
  state: FinancialLedgerState,
  evidenceId: string
): FinancialLedgerState {
  const ev = (state.transactionEvidence ?? []).find((e) => e.id === evidenceId);
  if (!ev) return state;

  const parent = state.transactions.find(
    (t) => t.id === ev.canonicalTransactionId
  );
  if (!parent || (parent.supportingEvidenceCount ?? 1) <= 1) return state;

  const nowIso = new Date().toISOString();
  const splitTxnId = `txn-split-${ev.id}`;
  const dateIso = ev.extractedDateIso ?? parent.timestampIso.slice(0, 10);
  const timestampIso =
    ev.hasExplicitTime && ev.extractedTime
      ? `${dateIso}T${ev.extractedTime}+05:30`
      : dateIso;

  const splitTxn: Transaction = {
    ...parent,
    id: splitTxnId,
    timestampIso,
    transactionDateIso: dateIso,
    transactionTime: ev.hasExplicitTime ? ev.extractedTime : undefined,
    hasExplicitTime: ev.hasExplicitTime,
    amountPaise: ev.amountPaise,
    verificationStatus: "user_confirmed",
    supportingEvidenceCount: 1,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  const nextAccounts = state.accounts.map((acc) => {
    if (acc.id === parent.sourceAccountId && ev.direction === "debit") {
      return { ...acc, balancePaise: acc.balancePaise - ev.amountPaise };
    }
    return acc;
  });

  const nextTxns = [
    splitTxn,
    ...state.transactions.map((t) =>
      t.id === parent.id
        ? {
            ...t,
            supportingEvidenceCount: Math.max(
              1,
              (t.supportingEvidenceCount ?? 2) - 1
            ),
            verificationStatus:
              (t.supportingEvidenceCount ?? 2) - 1 >= 2
                ? ("corroborated" as const)
                : ("user_confirmed" as const),
            updatedAtIso: nowIso,
          }
        : t
    ),
  ];

  const nextEvidences = (state.transactionEvidence ?? []).map((e) =>
    e.id === evidenceId ? { ...e, canonicalTransactionId: splitTxnId } : e
  );

  return {
    ...state,
    accounts: nextAccounts,
    transactions: nextTxns,
    transactionEvidence: nextEvidences,
  };
}

/**
 * Ingests normalized Account Aggregator (Setu AA) account & transaction payloads into
 * the unified ledger, corroborating matching UTRs/merchants across SMS, Email, UPI & Receipts
 * without duplicating expenses, and strictly checking whether the AA connection is active!
 */
export function ingestAccountAggregatorPayloadToLedger(params: {
  state: FinancialLedgerState;
  accounts: NormalizedAaAccountPayload[];
  isAuthoritativeBankFeed?: boolean;
}): {
  nextState: FinancialLedgerState;
  ingestedCount: number;
  corroboratedCount: number;
} {
  const { state, accounts, isAuthoritativeBankFeed = false } = params;

  const aaConn = (state.connections ?? []).find(
    (c) => c.id === "conn-account-aggregator"
  );
  if (aaConn && aaConn.mode === "disconnected") {
    throw new Error(
      "Account Aggregator connection is disconnected — synchronization blocked."
    );
  }

  let cursor = state;
  let ingestedCount = 0;
  let corroboratedCount = 0;

  for (const accPayload of accounts) {
    for (const txn of accPayload.transactions) {
      const dirWord = txn.direction === "credit" ? "credited to" : "debited from";
      const timeSegment =
        txn.hasExplicitTime && txn.transactionTime
          ? ` at ${txn.transactionTime}`
          : "";
      const refSegment = txn.utrOrRef ? ` (UPI Ref No ${txn.utrOrRef})` : "";
      const syntheticLine = `${accPayload.institutionName}: INR ${(txn.amountPaise / 100).toFixed(2)} ${dirWord} a/c ${txn.maskedAccountNumber} on ${txn.transactionDateIso}${timeSegment} towards ${txn.narration}${refSegment}.`;

      const outcome = ingestFinancialMessageToLedger({
        state: cursor,
        rawText: syntheticLine,
        sourceHint: "account_aggregator",
      });
      cursor = outcome.nextState;

      if (!outcome.wasIdempotentReplay) {
        ingestedCount += 1;
        if (outcome.inboxItem.resolutionStatus === "merged_into_ledger") {
          corroboratedCount += 1;
        }
      }

      if (isAuthoritativeBankFeed && outcome.inboxItem.linkedTransactionId) {
        const linkedId = outcome.inboxItem.linkedTransactionId;
        cursor = {
          ...cursor,
          transactions: cursor.transactions.map((t) =>
            t.id === linkedId
              ? { ...t, verificationStatus: "bank_confirmed" as const }
              : t
          ),
        };
      }
    }
  }

  return {
    nextState: cursor,
    ingestedCount,
    corroboratedCount,
  };
}

/**
 * Updates a connection's active/disconnected state (`Acceptance Test 7`).
 */
export function updateConnectionStatusInLedger(
  state: FinancialLedgerState,
  connectionId: FinancialConnectionId,
  patch: Partial<{
    mode: "live" | "sandbox" | "manual" | "disconnected" | "coming_soon";
    lastSyncAtIso?: string;
    importedTransactionCount?: number;
    lastError?: string;
    aaConsentId?: string;
    aaConsentStatus?: "PENDING" | "ACTIVE" | "REVOKED" | "EXPIRED";
    aaConsentExpiresAtIso?: string;
    gmailConnectedEmail?: string;
  }>
): FinancialLedgerState {
  const nowIso = new Date().toISOString();
  const existing = state.connections ?? [];
  const nextConnections = existing.map((c) =>
    c.id === connectionId ? { ...c, ...patch, updatedAtIso: nowIso } : c
  );
  return {
    ...state,
    connections: nextConnections,
  };
}

/**
 * Deletes transactions, inbox items, and supporting evidence imported from a specific source
 * when the user clicks "Delete Imported Data" in the Financial Connections Center.
 */
export function deleteImportedDataBySourceInLedger(
  state: FinancialLedgerState,
  sourceKind: InboxSourceKind
): FinancialLedgerState {
  const importSource = mapInboxSourceToTxnImportSource(sourceKind);
  const removedTxns = state.transactions.filter(
    (t) => t.importSource === importSource
  );
  const removedIds = new Set(removedTxns.map((t) => t.id));

  // Reverse live balance deductions for standalone deleted transactions
  const nextAccounts = state.accounts.map((acc) => {
    let delta = 0;
    for (const rt of removedTxns) {
      if (rt.isHistoricalReconciled) continue;
      if (rt.sourceAccountId === acc.id) {
        if (rt.kind === "income" || rt.kind === "refund") {
          delta -= rt.amountPaise;
        } else {
          delta += rt.amountPaise;
        }
      }
    }
    return delta !== 0 ? { ...acc, balancePaise: acc.balancePaise + delta } : acc;
  });

  return {
    ...state,
    accounts: nextAccounts,
    transactions: state.transactions.filter((t) => !removedIds.has(t.id)),
    inboxItems: (state.inboxItems ?? []).filter(
      (i) => i.sourceKind !== sourceKind
    ),
    transactionEvidence: (state.transactionEvidence ?? []).filter(
      (e) => e.sourceKind !== sourceKind && !removedIds.has(e.canonicalTransactionId)
    ),
  };
}
