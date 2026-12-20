import jsQR from "jsqr";
import { formatINR, rupeesToPaise } from "@/features/finance/currency";
import { calculateSafeToSpend } from "@/features/finance/engine/safe-to-spend";
import type { FinancialLedgerState } from "@/features/finance/types";
import {
  containsSensitiveOtpOrCredentials,
  extractDomainsFromText,
} from "@/features/inbox/engine/message-parser";
import type {
  DecodedUpiQrAnalysis,
  FakeCreditVerificationReport,
  ScamArchetype,
  ScamScanResult,
  SecurityPreferences,
} from "@/features/inbox/types";
import { parseIndianAmountCell } from "@/features/transactions/engine/statement-parser";
import { DEFAULT_SECURITY_PREFERENCES } from "./adaptive-risk-engine";

interface HeuristicScamRule {
  archetype: ScamArchetype;
  pattern: RegExp;
  indicator: string;
  weight: number;
}

const SCAM_HEURISTIC_RULES: HeuristicScamRule[] = [
  {
    archetype: "fake_kyc_update",
    pattern:
      /\b(kyc\s*(?:expired|suspended|pending|update)|pan\s*(?:card\s*)?(?:unlinked|blocked|expired)|account\s*will\s*be\s*(?:blocked|suspended|closed)\s*(?:today|in\s*24\s*hours)?)\b/i,
    indicator: "Artificial KYC / PAN account-suspension threat",
    weight: 48,
  },
  {
    archetype: "electricity_disconnection",
    pattern:
      /\b(electricity\s*(?:power|supply|connection)?\s*will\s*be\s*disconnected\s*tonight|eb\s*office\s*officer|previous\s*month\s*bill\s*not\s*updated.*disconnect)\b/i,
    indicator: "Fake 'electricity disconnection tonight' coercion",
    weight: 55,
  },
  {
    archetype: "fake_reward_points",
    pattern:
      /\b(reward\s*points\s*(?:worth|expiring\s*today)|redeem\s*(?:your\s*)?(?:hdfc|sbi|icici|axis)?\s*points\s*into\s*cash)\b/i,
    indicator: "Expiring credit-card reward points lure",
    weight: 42,
  },
  {
    archetype: "fake_tax_refund",
    pattern:
      /\b(income\s*tax\s*refund\s*of.*approved.*click|verify\s*account\s*for\s*itd?\s*refund)\b/i,
    indicator: "Unsolicited Income Tax refund link lure",
    weight: 45,
  },
  {
    archetype: "fake_courier_customs",
    pattern:
      /\b(fedex|dhl|bluedart|india\s*post|customs\s*department).*\b(illegal\s*items|seized|customs\s*clearance\s*fee|delivery\s*address\s*incomplete.*pay)\b/i,
    indicator: "Fake courier / customs seizure or fee demand",
    weight: 48,
  },
  {
    archetype: "fake_job_fee",
    pattern:
      /\b(part[- ]time\s*job|earn\s*(?:₹|rs\.?)?\s*\d{3,6}\s*daily|telegram\s*task|registration\s*fee\s*for\s*job|google\s*review\s*task)\b/i,
    indicator: "High-return part-time task or upfront job-fee lure",
    weight: 46,
  },
  {
    archetype: "investment_return_scam",
    pattern:
      /\b(guaranteed\s*(?:\d+%|double|3x)\s*(?:profit|returns)|vip\s*stock\s*group|institutional\s*ipo\s*allotment\s*whatsapp)\b/i,
    indicator: "Unrealistic guaranteed investment return promise",
    weight: 48,
  },
  {
    archetype: "lottery_prize_scam",
    pattern:
      /\b(won\s*(?:a\s*)?(?:lottery|lucky\s*draw|kbc\s*prize)|processing\s*fee\s*to\s*claim\s*prize)\b/i,
    indicator: "Advance-fee lottery or prize scam",
    weight: 50,
  },
  {
    archetype: "fake_loan_approval",
    pattern:
      /\b(instant\s*loan\s*approved.*no\s*cibil|pay\s*(?:processing|insurance|noc)\s*charge\s*before\s*disbursal)\b/i,
    indicator: "Upfront fee demanded before instant loan disbursal",
    weight: 46,
  },
  {
    archetype: "digital_arrest_impersonation",
    pattern:
      /\b(digital\s*arrest|cbi\s*warrant|mumbai\s*crime\s*branch|narcotics\s*control|enforcement\s*directorate.*video\s*call|transfer\s*to\s*rbi\s*verification\s*account)\b/i,
    indicator: "'Digital Arrest' / law-enforcement impersonation (no Indian agency conducts arrests or 'safe-account' checks on video calls)",
    weight: 75,
  },
  {
    archetype: "malicious_apk_request",
    pattern:
      /(\.apk\b|\binstall\s*(?:anydesk|rustdesk|quicksupport|teamviewer|bank[\w-]*\.apk)\b)/i,
    indicator: "Malicious .APK or remote screen-sharing installation request",
    weight: 70,
  },
  {
    archetype: "upi_collect_pin_scam",
    pattern:
      /\b(enter\s*(?:your\s*)?upi\s*pin\s*to\s*receive|approve\s*collect\s*request\s*to\s*get\s*cashback|scan\s*qr\s*to\s*receive\s*money)\b/i,
    indicator: "Deceptive claim asking to enter UPI PIN or scan QR to 'receive' money",
    weight: 68,
  },
  {
    archetype: "fake_payment_confirmation_refund",
    pattern:
      /\b(accidentally\s*(?:sent|transferred|credited)|sent\s*by\s*mistake.*send\s*back|wrong\s*number.*return\s*immediately)\b/i,
    indicator: "Urgent 'accidental credit — send money back immediately' pressure",
    weight: 56,
  },
];

/**
 * Deterministic rule-based scam & coercion analyzer.
 * Runs locally and alongside Gemini structured scanning without opening any links.
 */
export function runDeterministicScamAnalysis(rawText: string): Omit<
  ScamScanResult,
  "mode" | "modelUsed" | "transparentError" | "scannedAtIso"
> {
  const clean = rawText.trim();
  const detectedDomains = extractDomainsFromText(clean);
  const hasOtpOrCredentialRequest =
    /\b(share|send|enter|reply\s*with|verify)\b.*\b(otp|upi\s*pin|mpin|cvv|password|atm\s*pin)\b/i.test(
      clean
    );

  let score = 0;
  let primaryArchetype: ScamArchetype = "none_detected";
  let topWeight = 0;
  const riskIndicators: string[] = [];

  for (const rule of SCAM_HEURISTIC_RULES) {
    if (rule.pattern.test(clean)) {
      score += rule.weight;
      riskIndicators.push(rule.indicator);
      if (rule.weight > topWeight) {
        topWeight = rule.weight;
        primaryArchetype = rule.archetype;
      }
    }
  }

  if (hasOtpOrCredentialRequest) {
    score += 60;
    riskIndicators.push("Requests sensitive OTP, UPI PIN, CVV, or banking password");
    if (primaryArchetype === "none_detected") {
      primaryArchetype = "otp_credential_phishing";
    }
  }

  // Suspicious domain patterns
  for (const dom of detectedDomains) {
    if (
      /\b(bit\.ly|tinyurl\.com|rb\.gy|cutt\.ly|t\.me|is\.gd)\b/.test(dom) ||
      /\.(xyz|top|click|buzz|online|site|live|icu|cfd|apk)$/i.test(dom) ||
      /(?:sbi|hdfc|icici|axis|kotak|pnb|rbi|npci|bescom|kyc)[a-z0-9-]+(?:\.com|\.in\.net|\.org\.in|\.co)/i.test(
        dom
      )
    ) {
      score += 40;
      riskIndicators.push(`Suspicious or lookalike domain detected: ${dom}`);
      if (primaryArchetype === "none_detected") {
        primaryArchetype = "fake_kyc_update";
      }
    }
  }

  if (
    /\b(immediately|within\s*\d+\s*(?:mins?|minutes?|hours?)|tonight\s*at\s*9:30|last\s*warning|final\s*notice)\b/i.test(
      clean
    ) &&
    score > 0
  ) {
    score += 15;
    riskIndicators.push("Artificial countdown or extreme urgency pressure");
  }

  if (/\b(whatsapp|telegram)\b.*\b(contact|message|join|officer)\b/i.test(clean)) {
    score += 18;
    riskIndicators.push("Attempts to move banking/official communication to WhatsApp or Telegram");
  }

  // Extract claimed amount if present
  let extractedAmountPaise: number | undefined;
  const amtMatch = clean.match(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/i);
  if (amtMatch?.[1]) {
    const parsedAmt = parseIndianAmountCell(amtMatch[1]);
    if (parsedAmt && parsedAmt.amountPaise > 0) {
      extractedAmountPaise = parsedAmt.amountPaise;
    }
  }

  const clamped = Math.min(99, score);
  const riskLevel: ScamScanResult["riskLevel"] =
    clamped >= 75
      ? "critical"
      : clamped >= 50
        ? "high"
        : clamped >= 25
          ? "medium"
          : "low";

  const recommendedActions: string[] =
    riskLevel === "critical" || riskLevel === "high"
      ? [
          "Do NOT click links, scan attached QR codes, install .APK apps, or share OTP/UPI PINs.",
          "Open your official bank mobile app independently to check real account status or balances.",
          "If money was lost or credentials were shared, call the National Cybercrime Helpline 1930 immediately or report at https://cybercrime.gov.in/.",
        ]
      : riskLevel === "medium"
        ? [
            "Verify the sender and claim independently inside your official banking or utility app.",
            "Never enter your UPI PIN to receive a refund or reward.",
          ]
        : [
            "No obvious phishing patterns matched deterministic rules, but always verify unexpected payment links in your official bank app.",
          ];

  const uncertainties = [
    "Heuristic and AI text indicators highlight common scam patterns—they cannot verify sender telecom headers or live bank server logs.",
  ];

  const explanation =
    riskIndicators.length > 0
      ? `Detected ${riskIndicators.length} risk indicator(s) consistent with ${primaryArchetype.replace(/_/g, " ")}. FinGuard AI did not open or visit any embedded links.`
      : containsSensitiveOtpOrCredentials(clean)
        ? "Message contains an authentication OTP/code. Never share this code with anyone."
        : "No high-risk phishing or coercion patterns were detected in the supplied text.";

  return {
    riskLevel,
    riskIndicators,
    suspectedScamType: primaryArchetype,
    explanation,
    recommendedActions,
    uncertainties,
    extractedAmountPaise,
    detectedDomains,
  };
}

/**
 * Dedicated Fake Money-Received Verifier (Phase 3.5 Section 7).
 * Cross-checks an alleged incoming credit message against actual verified ledger records.
 * NEVER modifies account balances and NEVER declares missing matches as definitive fraud.
 */
export function verifyClaimedIncomingPayment(params: {
  claimedMessageText: string;
  ledger: FinancialLedgerState;
}): FakeCreditVerificationReport {
  const { claimedMessageText, ledger } = params;
  const clean = claimedMessageText.trim();

  let claimedAmountPaise = 0;
  const amtMatch = clean.match(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/i);
  if (amtMatch?.[1]) {
    claimedAmountPaise = parseIndianAmountCell(amtMatch[1])?.amountPaise ?? 0;
  }

  const refMatch = clean.match(/\b(\d{12}|[A-Za-z0-9]{8,18})\b/);
  const claimedReference =
    refMatch?.[1] && /\d{4}/.test(refMatch[1]) ? refMatch[1] : undefined;

  const hasRefundUrgencyPressure =
    /\b(accidentally|mistake|wrong\s*(?:number|upi|account)|send\s*(?:it\s*)?back|return\s*(?:the\s*)?money|immediately|urgent|hospital|emergency)\b/i.test(
      clean
    );

  // Search existing verified incoming transactions in the ledger
  const matchedLedgerTransactions = ledger.transactions
    .filter((t) => {
      if (t.kind !== "income" && t.kind !== "refund") return false;
      if (
        t.verificationStatus === "pending_verification" ||
        t.verificationStatus === "conflicting_evidence"
      ) {
        return false;
      }
      if (claimedAmountPaise > 0 && t.amountPaise === claimedAmountPaise) {
        return true;
      }
      if (
        claimedReference &&
        (t.upiReference === claimedReference ||
          t.transactionReference === claimedReference)
      ) {
        return true;
      }
      return false;
    })
    .map((t) => ({
      id: t.id,
      dateIso: t.transactionDateIso ?? t.timestampIso.slice(0, 10),
      merchant: t.merchant,
      amountPaise: t.amountPaise,
      verificationStatus: t.verificationStatus ?? "user_confirmed",
    }));

  const hasExactVerifiedMatch = matchedLedgerTransactions.length > 0;
  const latestImport = ledger.imports?.[0]?.importedAtIso;
  const dataFreshnessNote = latestImport
    ? `FinGuard workspace uses manual & statement-imported records (last statement import: ${latestImport.slice(0, 10)}). Always confirm real-time balance inside your official bank app.`
    : "FinGuard AI does not have a live real-time bank feed; verification reflects records imported or confirmed in your workspace.";

  const verdictBanner = hasExactVerifiedMatch
    ? `Found ${matchedLedgerTransactions.length} matching credit record(s) of ${formatINR(claimedAmountPaise)} in your workspace—still verify live settled balance inside your official bank app before sending any refund.`
    : "Payment not verified. Check your official bank application before returning any money.";

  const guidanceSteps = [
    "Open your official bank app or UPI app directly and check your live bank statement / passbook—never rely on an incoming SMS or WhatsApp screenshot.",
    hasRefundUrgencyPressure
      ? "High-pressure refund language detected ('accidentally sent / return immediately')—this is a common fake-SMS refund scam tactic."
      : "Even if a stranger genuinely sent funds by mistake, ask them to raise an official reversal request through their bank rather than transferring to a different UPI ID.",
    "FinGuard AI has NOT increased your balance or initiated any transfer from this message.",
  ];

  return {
    claimedAmountPaise,
    claimedReference,
    matchedLedgerTransactions,
    hasExactVerifiedMatch,
    hasRefundUrgencyPressure,
    dataFreshnessNote,
    verdictBanner,
    guidanceSteps,
  };
}

/**
 * Decodes raw RGBA pixel data locally using `jsQR` (100% local, zero network calls).
 */
export function decodeQrFromRgbaPixels(
  rgbaData: Uint8ClampedArray,
  width: number,
  height: number
): string | null {
  const result = jsQR(rgbaData, width, height, {
    inversionAttempts: "attemptBoth",
  });
  return result?.data?.trim() || null;
}

/**
 * Safely parses a decoded UPI QR string (`upi://pay?...`) WITHOUT ever opening or
 * executing the URL, checking Safe-to-Spend affordability, recipient history,
 * user thresholds, and deceptive "scan to receive money" traps.
 */
export function analyzeUpiQrPayload(params: {
  rawQrText: string;
  ledger: FinancialLedgerState;
  userContextClaim?: "paying_merchant" | "someone_said_scan_to_receive_money";
  preferences?: SecurityPreferences;
}): DecodedUpiQrAnalysis {
  const {
    rawQrText,
    ledger,
    userContextClaim = "paying_merchant",
    preferences = ledger.securityPreferences ?? DEFAULT_SECURITY_PREFERENCES,
  } = params;

  const trimmed = rawQrText.trim();
  const safeBreakdown = calculateSafeToSpend(ledger);
  const limitationsNote =
    "Successfully decoding a QR code never guarantees that a recipient or merchant is legitimate. FinGuard AI decodes QR payloads locally and never initiates payments.";

  let parsedUrl: URL | null = null;
  try {
    parsedUrl = new URL(trimmed);
  } catch {
    parsedUrl = null;
  }

  const lower = trimmed.toLowerCase();
  const isUpiPay =
    lower.startsWith("upi://pay") ||
    lower.startsWith("upi://mandate") ||
    lower.startsWith("bhim://upi");

  if (!parsedUrl || !isUpiPay) {
    return {
      rawSchemePrefix: trimmed.slice(0, 24),
      isValidUpiPayload: false,
      isPaymentOutflowInstruction: false,
      currency: "INR",
      isKnownRecipient: false,
      previousPaymentsCount: 0,
      exceedsSafeToSpend: false,
      safeToSpendPaise: safeBreakdown.safeToSpendPaise,
      exceedsLargeThreshold: false,
      exceedsUnknownPayeeThreshold: false,
      claimedAsReceivingMoneyTrap: false,
      riskTier: /^https?:\/\//i.test(trimmed) ? "review_recommended" : "low",
      warnings: [
        /^https?:\/\//i.test(trimmed)
          ? "This QR code contains a web URL rather than a standard UPI payment payload. FinGuard AI blocked automatic navigation—do not open unfamiliar QR web links."
          : "QR payload is not a standard Indian UPI payment string (upi://pay).",
      ],
      limitationsNote,
    };
  }

  const sp = parsedUrl.searchParams;
  const payeeUpiId = sp.get("pa")?.trim() || undefined;
  const payeeName = sp.get("pn")?.trim() || undefined;
  const rawAm = sp.get("am")?.trim();
  const currency = (sp.get("cu")?.trim() || "INR").toUpperCase();
  const transactionNote = sp.get("tn")?.trim() || undefined;
  const isMandate = lower.startsWith("upi://mandate");

  let requestedAmountPaise: number | undefined;
  if (rawAm) {
    const num = Number(rawAm);
    if (Number.isFinite(num) && num > 0) {
      requestedAmountPaise = rupeesToPaise(num);
    }
  }

  // Check recipient payment history
  const priorMatches = ledger.transactions.filter((t) => {
    const hay = `${t.merchant} ${t.description}`.toLowerCase();
    if (payeeUpiId && hay.includes(payeeUpiId.toLowerCase())) return true;
    if (
      payeeName &&
      payeeName.length >= 4 &&
      t.merchant.toLowerCase().includes(payeeName.toLowerCase())
    ) {
      return true;
    }
    return false;
  });

  const isKnownRecipient = priorMatches.length > 0;
  const warnings: string[] = [];
  let riskScore = 0;

  const claimedAsReceivingMoneyTrap =
    userContextClaim === "someone_said_scan_to_receive_money" ||
    /\b(refund|cashback|prize|receive|claim|won)\b/i.test(
      transactionNote ?? ""
    );

  if (claimedAsReceivingMoneyTrap) {
    riskScore += 85;
    warnings.push(
      "CRITICAL WARNING: This QR code is an OUTGOING PAYMENT instruction (`upi://pay`). Scanning it and entering your UPI PIN will DEDUCT money from your account—you NEVER scan a QR code to receive money!"
    );
  }

  if (isMandate) {
    riskScore += 40;
    warnings.push(
      "Recurring Auto-Pay Mandate (`upi://mandate`) detected—authorizing this sets up repeated future deductions."
    );
  }

  const exceedsSafeToSpend =
    requestedAmountPaise !== undefined &&
    requestedAmountPaise > safeBreakdown.safeToSpendPaise;

  const projectedSafeToSpendAfterPaise =
    requestedAmountPaise !== undefined
      ? safeBreakdown.safeToSpendPaise - requestedAmountPaise
      : undefined;

  if (exceedsSafeToSpend && requestedAmountPaise !== undefined) {
    riskScore += 42;
    const deficit = requestedAmountPaise - safeBreakdown.safeToSpendPaise;
    warnings.push(
      `Exceeds Safe-to-Spend: Paying ${formatINR(requestedAmountPaise)} exceeds your ${formatINR(safeBreakdown.safeToSpendPaise)} unreserved budget by ${formatINR(deficit)} and would dip into bill or savings reserves.`
    );
  }

  const exceedsLargeThreshold =
    requestedAmountPaise !== undefined &&
    requestedAmountPaise >= preferences.largeTransactionThresholdPaise;
  if (exceedsLargeThreshold && requestedAmountPaise !== undefined) {
    riskScore += 30;
    warnings.push(
      `Pre-filled amount (${formatINR(requestedAmountPaise)}) exceeds your ${formatINR(preferences.largeTransactionThresholdPaise)} large-payment alert threshold.`
    );
  }

  const exceedsUnknownPayeeThreshold =
    !isKnownRecipient &&
    requestedAmountPaise !== undefined &&
    requestedAmountPaise >= preferences.unknownBeneficiaryThresholdPaise;
  if (!isKnownRecipient) {
    if (exceedsUnknownPayeeThreshold && requestedAmountPaise !== undefined) {
      riskScore += 28;
      warnings.push(
        `First-time recipient (${payeeUpiId ?? payeeName ?? "Unknown VPA"}) requesting ${formatINR(requestedAmountPaise)} (above ${formatINR(preferences.unknownBeneficiaryThresholdPaise)} unknown-payee threshold).`
      );
    } else {
      warnings.push(
        `New recipient: You have no prior recorded payments to ${payeeUpiId ?? payeeName ?? "this UPI ID"}.`
      );
    }
  }

  const riskTier =
    riskScore >= 70
      ? "high"
      : riskScore >= 35
        ? "review_recommended"
        : "low";

  return {
    rawSchemePrefix: isMandate ? "upi://mandate" : "upi://pay",
    isValidUpiPayload: true,
    isPaymentOutflowInstruction: true,
    payeeName,
    payeeUpiId,
    requestedAmountPaise,
    currency,
    transactionNote,
    isKnownRecipient,
    previousPaymentsCount: priorMatches.length,
    exceedsSafeToSpend,
    safeToSpendPaise: safeBreakdown.safeToSpendPaise,
    projectedSafeToSpendAfterPaise,
    exceedsLargeThreshold,
    exceedsUnknownPayeeThreshold,
    claimedAsReceivingMoneyTrap,
    riskTier,
    warnings,
    limitationsNote,
  };
}
