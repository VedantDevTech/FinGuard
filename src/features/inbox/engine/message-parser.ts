import type {
  EssentialObligation,
  MerchantMemoryRule,
} from "@/features/finance/types";
import { categorizeTransactionDeterministic } from "@/features/transactions/engine/categorizer";
import {
  extractMerchantAndReferences,
  inferPaymentModeFromEvidence,
} from "@/features/transactions/engine/merchant-normalization";
import {
  parseIndianAmountCell,
  parseIndianStatementDate,
} from "@/features/transactions/engine/statement-parser";
import type {
  CreditIncomeSubtype,
  FinancialMessageClassification,
  InboxSourceKind,
  ParsedFinancialMessage,
} from "../types";

const INDIAN_BANK_PATTERNS: { name: string; re: RegExp }[] = [
  { name: "HDFC Bank", re: /\b(hdfc\s*bank|hdfcbk|hdfc)\b/i },
  { name: "State Bank of India", re: /\b(state\s*bank\s*of\s*india|sbiupi|sbinb|sbi\s*card|\bsbi\b)\b/i },
  { name: "ICICI Bank", re: /\b(icici\s*bank|icicib|\bicici\b)\b/i },
  { name: "Axis Bank", re: /\b(axis\s*bank|axisbk|\baxis\b)\b/i },
  { name: "Bank of Baroda", re: /\b(bank\s*of\s*baroda|bobtxn|barodabank|\bbob\b)\b/i },
  { name: "Kotak Mahindra Bank", re: /\b(kotak\s*mahindra|kotakb|\bkotak\b)\b/i },
  { name: "Punjab National Bank", re: /\b(punjab\s*national\s*bank|pnb\s*sms|\bpnb\b)\b/i },
];

const URL_DOMAIN_REGEX =
  /\b(?:https?:\/\/)?([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+)(?:\/[^\s]*)?/gi;

/**
 * Checks if raw input contains OTPs, UPI PINs, CVVs, or banking passwords.
 * Messages flagged true MUST NEVER be forwarded to external AI APIs.
 */
export function containsSensitiveOtpOrCredentials(rawText: string): boolean {
  const text = rawText.trim();
  if (!text) return false;
  return (
    /\b(otp|one[- ]time\s*password|verification\s*code|auth(?:entication)?\s*code|upi\s*pin|mpin|atm\s*pin|netbanking\s*password|cvv)\b/i.test(
      text
    ) ||
    /\b(\d{4,8})\s+is\s+your\s+(?:secret\s+)?(?:code|otp|pin)\b/i.test(text) ||
    /\bdo\s+not\s+share\s+(?:this\s+)?(?:otp|code|pin)\b/i.test(text)
  );
}

/**
 * Redacts OTPs, full account/card digits, and PINs to produce a minimized summary
 * safe for UI display and Firestore metadata without storing raw SMS/email text.
 */
export function sanitizeMessageSummary(rawText: string): string {
  return rawText
    .replace(/\b(\d{4,8})\b(?=.*?\b(?:otp|pin|code|cvv)\b)/gi, "[REDACTED_CODE]")
    .replace(/\b(?:otp|pin|cvv)[:\s-]*\d{3,8}\b/gi, "[REDACTED_SECRET]")
    .replace(/\b\d{12,19}\b/g, (m) => `••••${m.slice(-4)}`)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
}

export function extractDomainsFromText(rawText: string): string[] {
  const found = new Set<string>();
  const matches = rawText.matchAll(URL_DOMAIN_REGEX);
  for (const m of matches) {
    const host = (m[1] ?? "").toLowerCase();
    if (!host) continue;
    // Ignore UPI VPA suffixes (`@okicici` has no dot; ignore `.00` numeric)
    if (/^\d+\.\d+$/.test(host)) continue;
    const parts = host.split(".");
    const tld = parts[parts.length - 1] ?? "";
    if (tld.length < 2 || /^\d+$/.test(tld)) continue;
    // Check if preceded by `@` (email/VPA domain vs web link)
    const idx = m.index ?? 0;
    if (idx > 0 && rawText[idx - 1] === "@") continue;
    found.add(host);
  }
  return Array.from(found);
}

function detectSourceKind(rawText: string, explicitHint?: InboxSourceKind): InboxSourceKind {
  if (explicitHint) return explicitHint;
  const t = rawText.trim();
  if (/^(?:from:|subject:|dear\s+customer,|greetings\s+from)/im.test(t) && t.length > 180) {
    return "transaction_email";
  }
  if (/\b(phonepe|google\s*pay|gpay|paytm|bhim|cred)\b/i.test(t) && /\b(paid\s+to|sent\s+to|payment\s+of)\b/i.test(t)) {
    return "upi_notification";
  }
  if (
    /\b(kyc\s*expir|pan\s*update|account\s*will\s*be\s*blocked|electricity.*disconnect|digital\s*arrest|download.*\.apk|lottery|customs\s*parcel)\b/i.test(
      t
    )
  ) {
    return "suspicious_message";
  }
  return "bank_sms";
}

function extractAmountFromMessage(rawText: string): number | undefined {
  // Match INR / Rs. / ₹ followed by Indian formatted digits
  const patterns = [
    /(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/i,
    /\b(?:debited|credited|paid|sent|received|withdrawn|spent|deducted|amount)\s*(?:by|with|of|for|:)?\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)/i,
    /([\d,]+(?:\.\d{1,2})?)\s*(?:₹|rs\.?|inr)\s*(?:debited|credited|paid|sent|received)/i,
  ];

  for (const re of patterns) {
    const m = rawText.match(re);
    if (m?.[1]) {
      const parsed = parseIndianAmountCell(m[1]);
      if (parsed && parsed.amountPaise > 0) {
        return parsed.amountPaise;
      }
    }
  }
  return undefined;
}

function extractRunningBalanceFromMessage(rawText: string): number | undefined {
  const m = rawText.match(
    /\b(?:avl\.?\s*bal|available\s*balance|closing\s*balance|bal(?:ance)?)\s*(?:is|:|-)?\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)/i
  );
  if (m?.[1]) {
    const parsed = parseIndianAmountCell(m[1]);
    if (parsed) return parsed.amountPaise;
  }
  return undefined;
}

function extractDateAndTimeFromMessage(rawText: string): {
  dateIso?: string;
  timeStr?: string;
  hasExplicitTime: boolean;
} {
  let dateIso: string | undefined;

  // 1. Standard DD-MM-YYYY / DD/MM/YY / YYYY-MM-DD / DD MMM YYYY / 20Dec26
  const compactAlphaDate = rawText.match(
    /\b(\d{1,2})[\s\-/]*(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*[\s\-/,]*(\d{2,4})\b/i
  );
  if (compactAlphaDate) {
    const candidate = `${compactAlphaDate[1]} ${compactAlphaDate[2]} ${compactAlphaDate[3]}`;
    const p = parseIndianStatementDate(candidate);
    if (p) dateIso = p.dateIso;
  }

  if (!dateIso) {
    const numericDate = rawText.match(
      /\b(\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b/
    );
    if (numericDate?.[1]) {
      const p = parseIndianStatementDate(numericDate[1]);
      if (p) dateIso = p.dateIso;
    }
  }

  // 2. Explicit clock time (e.g. "at 1:30 PM", "13:30:05", "02:34 AM") — NEVER invent if absent!
  let timeStr: string | undefined;
  const amPmMatch = rawText.match(
    /\b(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)\b/i
  );
  if (amPmMatch) {
    let hh = Number(amPmMatch[1]);
    const mm = Number(amPmMatch[2]);
    const ss = amPmMatch[3] ? Number(amPmMatch[3]) : 0;
    const mer = amPmMatch[4]!.toUpperCase();
    if (mer === "PM" && hh < 12) hh += 12;
    if (mer === "AM" && hh === 12) hh = 0;
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      timeStr = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
    }
  } else {
    const h24Match = rawText.match(/\b([01]?\d|2[0-3]):([0-5]\d):([0-5]\d)\b/);
    if (h24Match) {
      timeStr = `${String(Number(h24Match[1])).padStart(2, "0")}:${h24Match[2]}:${h24Match[3]}`;
    } else {
      const atTimeMatch = rawText.match(
        /\b(?:at|time[:\s])\s*([01]?\d|2[0-3]):([0-5]\d)\b/i
      );
      if (atTimeMatch) {
        timeStr = `${String(Number(atTimeMatch[1])).padStart(2, "0")}:${atTimeMatch[2]}:00`;
      }
    }
  }

  return {
    dateIso,
    timeStr,
    hasExplicitTime: Boolean(timeStr),
  };
}

function extractCounterpartyFromMessage(rawText: string): {
  merchantDisplay?: string;
  upiId?: string;
  upiRef?: string;
  bankRef?: string;
} {
  const vpaMatch = rawText.match(/\b([a-zA-Z0-9._-]+@[a-zA-Z]{2,15})\b/);
  const upiId =
    vpaMatch?.[1] && !/\.(com|in|org|net|co)$/i.test(vpaMatch[1])
      ? vpaMatch[1].toLowerCase()
      : undefined;

  let upiRef: string | undefined;
  const upiRefMatch = rawText.match(
    /(?:upi\s*(?:ref(?:\s*no\.?)?|txn\s*id|id)?|ref\s*no\.?|utr|rrn)[:\s#-]*(\d{12})\b/i
  );
  if (upiRefMatch?.[1]) {
    upiRef = upiRefMatch[1];
  } else if (/\bupi\b/i.test(rawText)) {
    const bare12 = rawText.match(/\b(\d{12})\b/);
    if (bare12?.[1]) upiRef = bare12[1];
  }

  let bankRef: string | undefined;
  const refMatch = rawText.match(
    /(?:ref(?:\s*no\.?)?|txn\s*id|reference|utr|imps\s*ref)[:\s#-]*([A-Za-z0-9]{6,22})\b/i
  );
  if (refMatch?.[1] && !/^(?:no|number|id)$/i.test(refMatch[1])) {
    bankRef = refMatch[1];
  }

  // Extract merchant phrase ("paid to Swiggy", "trf to RAJESH SHARMA", "at AMAZON", "Swiggy Order", "Merchant: Swiggy")
  const merchantPatterns = [
    /\b(?:paid\s+to|sent\s+to|trf\s+to|transfer(?:red)?\s+to|spent\s+(?:on\s+[\w\s]+)?at|purchase\s+at|towards|merchant[:\s]+)\s+([A-Za-z0-9][A-Za-z0-9\s.&'-]{1,42}?)(?=\s*(?:on\b|at\b|ref\b|upi\b|via\b|using\b|avl\b|bal\b|rs\b|inr\b|₹|\.|,|\(|;|$))/i,
    /\b([A-Za-z][A-Za-z0-9\s.&'-]{2,28}?)\s+(?:order\s*(?:receipt|total|confirmed|summary)|tax\s*invoice|receipt)\b/i,
    /\b(?:to|by)\s+(?!(?:a\/c|acct|account|your|self|vpa)\b)([A-Za-z0-9][A-Za-z0-9\s.&'-]{1,42}?)(?=\s*(?:on\b|at\b|ref\b|upi\b|via\b|using\b|avl\b|bal\b|rs\b|inr\b|₹|\.|,|\(|;|$))/i,
    /\b([A-Z][A-Z0-9\s&]{2,32})\s+credited\b/,
    /\bfrom\s+(?!(?:a\/c|acct|account|your)\b)([A-Za-z0-9][A-Za-z0-9\s.&'-]{2,36}?)(?=\s*(?:on\b|at\b|ref\b|upi\b|via\b|avl\b|bal\b|\.|,|\(|$))/i,
  ];

  let merchantDisplay: string | undefined;
  for (const re of merchantPatterns) {
    const m = rawText.match(re);
    if (m?.[1]) {
      const candidate = m[1]
        .replace(/^vpa\s+/i, "")
        .replace(/\b(?:a\/c|acct|account)\b.*$/i, "")
        .trim();
      if (candidate.length >= 2) {
        merchantDisplay = candidate;
        break;
      }
    }
  }

  if (!merchantDisplay && upiId) {
    merchantDisplay = upiId.split("@")[0]!.replace(/[._-]+/g, " ").toUpperCase();
  }

  return { merchantDisplay, upiId, upiRef, bankRef };
}

function classifyCreditSubtype(
  rawText: string,
  amountPaise: number,
  expectedSalaryPaise = 0
): CreditIncomeSubtype {
  const t = rawText.toLowerCase();
  if (/\b(salary|payroll|stipend|sal\s*cr|monthly\s*pay)\b/.test(t)) {
    return "salary";
  }
  if (/\b(refund|chargeback|return\s*credit|order\s*cancel)\b/.test(t)) {
    return "refund";
  }
  if (/\b(cashback|reward\s*credit)\b/.test(t)) {
    return "cashback";
  }
  if (/\b(interest\s*cr|int\.?\s*pd|quarterly\s*interest|savings\s*interest)\b/.test(t)) {
    return "interest";
  }
  if (/\b(loan\s*disburs|disbursed)\b/.test(t)) {
    return "loan_disbursement";
  }
  if (/\b(self\s*transfer|own\s*account|internal\s*transfer)\b/.test(t)) {
    return "internal_account_transfer";
  }
  if (/\b(freelance|consulting|retainer|client\s*invoice|upwork)\b/.test(t)) {
    return "freelance_income";
  }
  if (/\b(business\s*settlement|merchant\s*settlement|razorpay\s*settlement)\b/.test(t)) {
    return "business_income";
  }
  if (
    expectedSalaryPaise > 0 &&
    /\b(neft|rtgs|ach\s*cr|cms)\b/.test(t) &&
    Math.abs(amountPaise - expectedSalaryPaise) <= expectedSalaryPaise * 0.1
  ) {
    return "salary";
  }
  if (/\b(upi|imps)\b/.test(t)) {
    return "personal_transfer";
  }
  return "unknown_credit";
}

/**
 * Deterministic Indian financial message classifier & extractor.
 * Reuses Phase 3's date, integer-paise amount, narration, and category engines.
 * Never invents missing fields and never treats requests/promos/failures as completed transactions.
 */
export function parseFinancialMessageDeterministic(params: {
  rawText: string;
  sourceHint?: InboxSourceKind;
  merchantRules?: MerchantMemoryRule[];
  obligations?: EssentialObligation[];
  expectedSalaryPaise?: number;
}): ParsedFinancialMessage {
  const {
    rawText,
    sourceHint,
    merchantRules = [],
    obligations = [],
    expectedSalaryPaise = 0,
  } = params;

  const clean = rawText.trim();
  const containsOtp = containsSensitiveOtpOrCredentials(clean);
  const sanitizedSummary = sanitizeMessageSummary(clean);
  const detectedDomains = extractDomainsFromText(clean);
  const detectedSourceKind = detectSourceKind(clean, sourceHint);

  const hasRefundPressureLanguage =
    /\b(accidentally\s*(?:sent|transferred|credited)|sent\s*by\s*mistake|return\s*(?:the\s*)?money\s*immediately|send\s*back\s*immediately|wrong\s*upi|kindly\s*refund\s*urgent)\b/i.test(
      clean
    );

  // Detect scam / phishing heuristic indicators
  const heuristicRiskIndicators: string[] = [];
  if (
    /\b(kyc\s*(?:expired|suspended|update)|pan\s*card\s*blocked|account\s*will\s*be\s*(?:blocked|frozen|suspended))\b/i.test(
      clean
    )
  ) {
    heuristicRiskIndicators.push("Account freeze / KYC suspension urgency threat");
  }
  if (
    /\b(electricity\s*(?:power|supply|connection)?\s*will\s*be\s*disconnected\s*tonight|unpaid\s*bill.*disconnect)\b/i.test(
      clean
    )
  ) {
    heuristicRiskIndicators.push("Electricity disconnection tonight coercion");
  }
  if (
    /\b(digital\s*arrest|cbi\s*officer|narcotics\s*parcel|ed\s*summon|supreme\s*court\s*warrant|skype\s*interrogation)\b/i.test(
      clean
    )
  ) {
    heuristicRiskIndicators.push("Law-enforcement / 'Digital Arrest' impersonation");
  }
  if (/\.apk\b|\binstall\s*(?:this\s*)?(?:app|apk|anydesk|rustdesk|teamviewer|quicksupport)\b/i.test(clean)) {
    heuristicRiskIndicators.push("Malicious APK or remote-screen-access installation prompt");
  }
  if (containsOtp && (detectedDomains.length > 0 || /\b(share|forward|reply|enter)\b/i.test(clean))) {
    heuristicRiskIndicators.push("Requests sharing or entering a sensitive OTP / PIN");
  }
  if (hasRefundPressureLanguage) {
    heuristicRiskIndicators.push("Urgent 'accidental credit — send money back' social engineering pattern");
  }
  if (
    detectedDomains.some(
      (d) =>
        /\b(bit\.ly|tinyurl\.com|rb\.gy|t\.me|shorturl)\b/.test(d) ||
        /(?:sbi|hdfc|icici|axis|kyc|reward|ebill|refund|salary|payroll)[a-z0-9-]*\.(?:xyz|top|click|online|site|info|live|buzz|in\.net)/i.test(
          d
        )
    )
  ) {
    heuristicRiskIndicators.push(
      `Suspicious lookalike or shortened domain (${detectedDomains.join(", ")})`
    );
  }
  if (
    /\b(salary|payroll)\b/i.test(clean) &&
    /\b(click\s*(?:here|link)|claim\s*(?:your\s*)?salary|processing\s*fee|verify\s*bank\s*password|enter\s*upi\s*pin)\b/i.test(
      clean
    )
  ) {
    heuristicRiskIndicators.push(
      "Spoofed / fake salary credit lure demanding link click, fee, or PIN"
    );
  }

  let institutionName: string | undefined;
  for (const b of INDIAN_BANK_PATTERNS) {
    if (b.re.test(clean)) {
      institutionName = b.name;
      break;
    }
  }

  const acctMatch = clean.match(
    /(?:a\/c|acct|account|ac|card)\s*(?:no\.?|number|ending)?[\s:*-]*(?:x+|\*+|•+)?(\d{3,4})\b/i
  );
  const maskedAccount = acctMatch?.[1] ? `•••• ${acctMatch[1]}` : undefined;

  const amountPaise = extractAmountFromMessage(clean);
  const runningBalancePaise = extractRunningBalanceFromMessage(clean);
  const dt = extractDateAndTimeFromMessage(clean);
  const party = extractCounterpartyFromMessage(clean);

  // 1. Check pure OTP message without completed transaction
  const hasDebitVerb =
    /\b(debited|spent|paid|sent|withdrawn|deducted|dr\.?\s*(?:from|for))\b/i.test(
      clean
    );
  const hasCreditVerb =
    /\b(credited|received|deposited|refunded|cashback\s*of|cr\.?\s*to)\b/i.test(
      clean
    );

  if (containsOtp && !hasDebitVerb && !hasCreditVerb) {
    return {
      classification:
        heuristicRiskIndicators.length > 0
          ? "suspicious_message"
          : "non_financial_message",
      detectedSourceKind,
      institutionName,
      maskedAccount,
      amountPaise,
      hasExplicitTime: dt.hasExplicitTime,
      transactionDateIso: dt.dateIso,
      transactionTime: dt.timeStr,
      isPaymentRequestOnly: false,
      isPromotionalOrNonFinancial: heuristicRiskIndicators.length === 0,
      containsSensitiveOtpOrPin: true,
      hasRefundPressureLanguage,
      detectedDomains,
      heuristicRiskIndicators,
      confidence: 0.96,
      sanitizedSummary,
    };
  }

  // 2. High-confidence scam / phishing message (without real bank reference or with scam threats)
  if (
    heuristicRiskIndicators.length > 0 &&
    !hasRefundPressureLanguage &&
    (!party.upiRef || detectedSourceKind === "suspicious_message" || heuristicRiskIndicators.length >= 2)
  ) {
    return {
      classification: "suspicious_message",
      detectedSourceKind: "suspicious_message",
      institutionName,
      maskedAccount,
      amountPaise,
      hasExplicitTime: dt.hasExplicitTime,
      transactionDateIso: dt.dateIso,
      transactionTime: dt.timeStr,
      merchantOrCounterparty: party.merchantDisplay,
      detectedDomains,
      isPaymentRequestOnly: false,
      isPromotionalOrNonFinancial: false,
      containsSensitiveOtpOrPin: containsOtp,
      hasRefundPressureLanguage,
      heuristicRiskIndicators,
      confidence: 0.92,
      sanitizedSummary,
    };
  }

  // 3. Promotional offers or UPI collect / bill reminders (never treated as completed transactions!)
  const isPromo =
    /\b(pre-?approved|apply\s*now|get\s*(?:instant\s*)?loan\s*up\s*to|congratulations!?\s*you\s*are\s*eligible|lifetime\s*free\s*card|offer\s*valid)\b/i.test(
      clean
    );
  const isCollectRequest =
    /\b(has\s*requested|collect\s*request|request(?:ed)?\s*money|approve\s*request\s*to\s*pay|bill\s*(?:of|for).*is\s*due\s*on)\b/i.test(
      clean
    );

  if (isPromo) {
    return {
      classification: "non_financial_message",
      detectedSourceKind,
      institutionName,
      amountPaise,
      hasExplicitTime: dt.hasExplicitTime,
      isPaymentRequestOnly: false,
      isPromotionalOrNonFinancial: true,
      containsSensitiveOtpOrPin: containsOtp,
      hasRefundPressureLanguage: false,
      detectedDomains,
      heuristicRiskIndicators,
      confidence: 0.93,
      sanitizedSummary,
    };
  }

  if (isCollectRequest) {
    return {
      classification: /\b(due\s*on|upcoming|auto-?debit\s*scheduled)\b/i.test(clean)
        ? "upcoming_bill"
        : "pending_transaction",
      detectedSourceKind,
      institutionName,
      maskedAccount,
      direction: "debit",
      amountPaise,
      transactionDateIso: dt.dateIso,
      transactionTime: dt.timeStr,
      hasExplicitTime: dt.hasExplicitTime,
      merchantOrCounterparty: party.merchantDisplay ?? "Payment Request",
      upiId: party.upiId,
      isPaymentRequestOnly: true,
      isPromotionalOrNonFinancial: false,
      containsSensitiveOtpOrPin: containsOtp,
      hasRefundPressureLanguage,
      detectedDomains,
      heuristicRiskIndicators: [
        ...heuristicRiskIndicators,
        ...(isCollectRequest && !/\bdue\s*on\b/i.test(clean)
          ? ["Incoming collect request — approving deducts money from your account"]
          : []),
      ],
      confidence: 0.9,
      sanitizedSummary,
    };
  }

  // 4. Failed or Pending transaction notifications
  if (/\b(failed|declined|unsuccessful|could\s*not\s*be\s*processed)\b/i.test(clean) && amountPaise) {
    return {
      classification: "failed_transaction",
      detectedSourceKind,
      institutionName,
      maskedAccount,
      amountPaise,
      transactionDateIso: dt.dateIso,
      transactionTime: dt.timeStr,
      hasExplicitTime: dt.hasExplicitTime,
      merchantOrCounterparty: party.merchantDisplay ?? "Declined Payment",
      upiId: party.upiId,
      upiReference: party.upiRef,
      bankReference: party.bankRef,
      isPaymentRequestOnly: false,
      isPromotionalOrNonFinancial: false,
      containsSensitiveOtpOrPin: containsOtp,
      hasRefundPressureLanguage: false,
      detectedDomains,
      heuristicRiskIndicators,
      confidence: 0.94,
      sanitizedSummary,
    };
  }

  if (/\b(pending|processing|awaiting\s*confirmation)\b/i.test(clean) && amountPaise && !hasDebitVerb && !hasCreditVerb) {
    return {
      classification: "pending_transaction",
      detectedSourceKind,
      institutionName,
      maskedAccount,
      amountPaise,
      transactionDateIso: dt.dateIso,
      transactionTime: dt.timeStr,
      hasExplicitTime: dt.hasExplicitTime,
      merchantOrCounterparty: party.merchantDisplay ?? "Pending Transaction",
      isPaymentRequestOnly: false,
      isPromotionalOrNonFinancial: false,
      containsSensitiveOtpOrPin: containsOtp,
      hasRefundPressureLanguage: false,
      detectedDomains,
      heuristicRiskIndicators,
      confidence: 0.88,
      sanitizedSummary,
    };
  }

  // 5. Unrelated personal chat / non-financial text
  if (!amountPaise || (!hasDebitVerb && !hasCreditVerb)) {
    return {
      classification: "non_financial_message",
      detectedSourceKind,
      hasExplicitTime: dt.hasExplicitTime,
      isPaymentRequestOnly: false,
      isPromotionalOrNonFinancial: true,
      containsSensitiveOtpOrPin: containsOtp,
      hasRefundPressureLanguage,
      detectedDomains,
      heuristicRiskIndicators,
      confidence: 0.95,
      sanitizedSummary,
    };
  }

  // 6. Financial Credit or Debit Event
  // Careful when both "debited" and "credited" appear in HDFC/ICICI SMS ("Acct XX9942 debited for Rs 450; SWIGGY credited")
  let direction: "debit" | "credit" = "debit";
  const debitIdx = clean.search(/\b(debited|spent|paid|sent|withdrawn|deducted|dr\.?)\b/i);
  const creditIdx = clean.search(/\b(credited|received|deposited|refunded|cashback)\b/i);

  if (creditIdx !== -1 && (debitIdx === -1 || creditIdx < debitIdx)) {
    direction = "credit";
  }

  const normInfo = extractMerchantAndReferences(party.merchantDisplay, clean);
  const modeInfo = inferPaymentModeFromEvidence(
    undefined,
    clean,
    "INR",
    /\bcredit\s*card\b/i.test(clean)
  );

  const catInfo = categorizeTransactionDeterministic({
    merchant: normInfo.merchantDisplay,
    normalizedMerchant: normInfo.normalizedMerchant,
    description: sanitizedSummary,
    direction,
    amountPaise,
    paymentMode: modeInfo.paymentMode,
    merchantRules,
    obligations,
  });

  let classification: FinancialMessageClassification;
  let creditSubtype: CreditIncomeSubtype | undefined;

  if (direction === "credit") {
    creditSubtype = classifyCreditSubtype(clean, amountPaise, expectedSalaryPaise);
    if (creditSubtype === "salary") classification = "salary_received";
    else if (creditSubtype === "refund") {
      classification = /\breversal|reversed\b/i.test(clean) ? "reversal" : "refund";
    } else if (creditSubtype === "cashback") classification = "cashback";
    else if (creditSubtype === "interest") classification = "interest_credit";
    else if (creditSubtype === "loan_disbursement") classification = "loan_disbursement";
    else if (modeInfo.paymentMode === "UPI") classification = "upi_money_received";
    else classification = "money_credited";
  } else {
    if (modeInfo.paymentMode === "ATM_WITHDRAWAL") classification = "atm_withdrawal";
    else if (catInfo.detailedCategory === "loan_emi" || modeInfo.paymentMode === "NACH_EMI")
      classification = "emi_deduction";
    else if (catInfo.detailedCategory === "credit_card_repayment")
      classification = "credit_card_repayment";
    else if (catInfo.detailedCategory === "subscriptions")
      classification = "subscription_renewal";
    else if (modeInfo.paymentMode === "CREDIT_CARD")
      classification = "credit_card_purchase";
    else if (modeInfo.paymentMode === "DEBIT_CARD")
      classification = "debit_card_purchase";
    else if (modeInfo.paymentMode === "UPI" || modeInfo.paymentMode === "UPI_QR")
      classification = "upi_payment";
    else if (
      modeInfo.paymentMode === "NEFT" ||
      modeInfo.paymentMode === "RTGS" ||
      modeInfo.paymentMode === "IMPS" ||
      modeInfo.paymentMode === "INTERNAL_TRANSFER"
    )
      classification = "bank_transfer";
    else classification = "money_debited";
  }

  return {
    classification,
    creditSubtype,
    detectedSourceKind,
    institutionName,
    maskedAccount,
    direction,
    amountPaise,
    runningBalancePaise,
    transactionDateIso: dt.dateIso,
    transactionTime: dt.timeStr,
    hasExplicitTime: dt.hasExplicitTime,
    merchantOrCounterparty: normInfo.merchantDisplay,
    normalizedMerchant: normInfo.normalizedMerchant,
    upiId: party.upiId,
    upiReference: party.upiRef ?? normInfo.upiReference,
    bankReference: party.bankRef ?? normInfo.inferredReference,
    paymentMode: modeInfo.paymentMode,
    detailedCategory:
      creditSubtype === "salary" ? "salary" : catInfo.detailedCategory,
    spendingPurpose: catInfo.spendingPurpose,
    isPaymentRequestOnly: false,
    isPromotionalOrNonFinancial: false,
    containsSensitiveOtpOrPin: containsOtp,
    hasRefundPressureLanguage,
    detectedDomains,
    heuristicRiskIndicators,
    confidence: hasRefundPressureLanguage ? 0.45 : 0.91,
    sanitizedSummary,
  };
}
