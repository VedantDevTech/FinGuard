import type { PaymentMode } from "@/features/finance/types";

const NOISE_PREFIXES = [
  /^upi[-/\s]+/i,
  /^pos[-/\s]+/i,
  /^qr[-/\s]+/i,
  /^imps[-/\s]+/i,
  /^neft[-/\s]+/i,
  /^rtgs[-/\s]+/i,
  /^nach[-/\s]+/i,
  /^ecs[-/\s]+/i,
  /^ach[-/\s]+/i,
  /^bbps[-/\s]+/i,
  /^ecom[-/\s]+/i,
  /^inb[-/\s]+/i,
  /^bil[-/\s]+/i,
  /^me\s+dc\s+si[-/\s]*/i,
];

const HANDLE_OR_REF_TOKENS =
  /\b([a-z0-9._-]+@[a-z]{2,15}|\d{9,18}|[a-z]{4}0[a-z0-9]{6}|xxxx+\d{2,4})\b/gi;

/**
 * Extracts a clean human-readable merchant/counterparty display name and a
 * deterministic normalized lookup key from noisy Indian bank narrations
 * (e.g. "UPI-RAMESH ENTERPRISES-ramesh@okaxis-435412987654-Tea" -> "RAMESH ENTERPRISES").
 * Never invents names when description is empty.
 */
export function extractMerchantAndReferences(
  rawMerchant: string | undefined,
  rawDescription: string | undefined
): {
  merchantDisplay: string;
  normalizedMerchant: string;
  upiReference?: string;
  inferredReference?: string;
} {
  const explicitMerchant = (rawMerchant ?? "").trim();
  const narration = (rawDescription ?? "").trim();
  const combined = `${explicitMerchant} ${narration}`.trim();

  // Extract 12-digit UPI RRN/UTR only when UPI indicator is present in narration
  let upiReference: string | undefined;
  if (/\bupi\b|@[a-z]{2,12}/i.test(combined)) {
    const upiRefMatch = combined.match(/(?:^|[-/\s:])(\d{12})(?:$|[-/\s:])/);
    if (upiRefMatch?.[1]) {
      upiReference = upiRefMatch[1];
    }
  }

  // Extract explicit alphanumeric bank/NEFT/IMPS ref if clearly tagged
  let inferredReference: string | undefined = upiReference;
  if (!inferredReference) {
    const taggedRef = combined.match(
      /(?:ref(?:\s*no)?\.?|utr|rrn|txn\s*id)[:\s#-]*([A-Za-z0-9]{6,24})/i
    );
    if (taggedRef?.[1]) {
      inferredReference = taggedRef[1];
    }
  }

  if (explicitMerchant.length >= 2) {
    return {
      merchantDisplay: explicitMerchant,
      normalizedMerchant: normalizeMerchantKey(explicitMerchant),
      upiReference,
      inferredReference,
    };
  }

  if (!narration) {
    return {
      merchantDisplay: "Unlabeled Entry",
      normalizedMerchant: "unlabeled entry",
      upiReference,
      inferredReference,
    };
  }

  // Parse structured delimited Indian bank narrations: UPI-MERCHANT-vpa-ref-note or UPI/ref/MERCHANT/...
  const slashOrDashTokens = narration
    .split(/[-/|]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const RAIL_KEYWORDS = new Set([
    "UPI",
    "UPIQR",
    "POS",
    "IMPS",
    "NEFT",
    "RTGS",
    "NACH",
    "ACH",
    "ECS",
    "BBPS",
    "INB",
    "BIL",
    "ECOM",
    "DR",
    "CR",
    "P2M",
    "P2A",
    "P2P",
    "COLLECT",
    "PAY",
    "WDL",
    "DEP",
  ]);

  let candidate = "";
  for (const tok of slashOrDashTokens) {
    const upper = tok.toUpperCase();
    if (RAIL_KEYWORDS.has(upper)) continue;
    if (/^\d+$/.test(tok)) continue; // pure numeric ref/date
    if (/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(tok)) continue; // IFSC
    if (tok.includes("@")) continue; // UPI VPA handle
    if (/^(?:xx+|\*+)\d+$/i.test(tok)) continue; // masked acct
    if (tok.length >= 2) {
      candidate = tok;
      break;
    }
  }

  if (!candidate) {
    let stripped = narration;
    for (const re of NOISE_PREFIXES) {
      stripped = stripped.replace(re, "");
    }
    stripped = stripped.replace(HANDLE_OR_REF_TOKENS, " ").replace(/\s+/g, " ").trim();
    candidate = stripped || narration.slice(0, 60);
  }

  return {
    merchantDisplay: candidate.slice(0, 90),
    normalizedMerchant: normalizeMerchantKey(candidate),
    upiReference,
    inferredReference,
  };
}

export function normalizeMerchantKey(raw: string): string {
  let clean = raw.toLowerCase().trim();
  for (const re of NOISE_PREFIXES) {
    clean = clean.replace(re, "");
  }
  clean = clean
    .replace(HANDLE_OR_REF_TOKENS, " ")
    .replace(/\b(pvt|ltd|private|limited|india|bangalore|bengaluru|mumbai|pune|delhi|hyderabad)\b/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return clean || raw.toLowerCase().trim();
}

/**
 * Infers payment rail strictly from evidence present in explicit mode column or narration.
 */
export function inferPaymentModeFromEvidence(
  explicitModeRaw: string | undefined,
  narration: string,
  currency = "INR",
  isCreditCardStatement = false
): {
  paymentMode: PaymentMode;
  counterpartyKind: "merchant" | "p2p_transfer" | "self_transfer";
} {
  const combined = `${explicitModeRaw ?? ""} ${narration}`.toUpperCase();

  // Self-transfer check
  const isSelfTransfer =
    /\b(SELF\s*TRANSFER|OWN\s*ACCOUNT|INTERNAL\s*TRANSFER|SWEEP\s*TRANSFER|TO\s*SELF)\b/.test(
      combined
    );

  if (currency.toUpperCase() !== "INR" || /\b(INTL|FOREX|USD|EUR|GBP|AED|SGD)\b/.test(combined)) {
    return { paymentMode: "INTERNATIONAL_CARD", counterpartyKind: "merchant" };
  }

  if (isSelfTransfer) {
    return { paymentMode: "INTERNAL_TRANSFER", counterpartyKind: "self_transfer" };
  }

  if (/\b(ATM|CASH\s*WDL|ATM\s*WDL|NFS\s*CASH)\b/.test(combined)) {
    return { paymentMode: "ATM_WITHDRAWAL", counterpartyKind: "self_transfer" };
  }
  if (/\b(UPI\s*QR|BHARATPE|PHONEPE\s*QR|PAYTM\s*QR|QR\s*SCAN)\b/.test(combined)) {
    return { paymentMode: "UPI_QR", counterpartyKind: "merchant" };
  }
  if (/\bUPI\b|@[A-Z]{2,12}/.test(combined)) {
    const looksLikeBusiness =
      /\b(ENT|ENTERPRISE|ENTERPRISES|TRADERS|STORE|MART|CAFE|TEA|HOTEL|RESTAURANT|SWIGGY|ZOMATO|ZEPTO|BLINKIT|AMAZON|FLIPKART|UBER|OLA|RAPIDO|PHARMACY|MEDICAL|HOSPITAL|CANTEEN|BAKERY|SUPERMARKET|PVT|LTD|PAYTMQR|BHARATPE)\b/.test(
        combined
      );
    const looksLikeP2P =
      !looksLikeBusiness &&
      (/\b(SENT\s*TO|FRIEND|FAMILY|SPLIT|SHARED|MOM|DAD|BROTHER|SISTER)\b/.test(
        combined
      ) ||
        /\bP2P\b/.test(combined));
    return {
      paymentMode: "UPI",
      counterpartyKind: looksLikeP2P ? "p2p_transfer" : "merchant",
    };
  }
  if (/\bRTGS\b/.test(combined)) {
    return { paymentMode: "RTGS", counterpartyKind: "merchant" };
  }
  if (/\bNEFT\b/.test(combined)) {
    return { paymentMode: "NEFT", counterpartyKind: "merchant" };
  }
  if (/\bIMPS\b/.test(combined)) {
    return { paymentMode: "IMPS", counterpartyKind: "merchant" };
  }
  if (/\bNACH\b|\bACH\s*DR\b/.test(combined)) {
    return { paymentMode: "NACH_EMI", counterpartyKind: "merchant" };
  }
  if (/\bECS\b/.test(combined)) {
    return { paymentMode: "ECS", counterpartyKind: "merchant" };
  }
  if (/\b(AUTO\s*DEBIT|AUTODEBIT|SI\s*DR|STANDING\s*INSTRUCTION|E-MANDATE)\b/.test(combined)) {
    return { paymentMode: "AUTO_DEBIT", counterpartyKind: "merchant" };
  }
  if (/\b(BBPS|BILLPAY|BHARAT\s*BILL)\b/.test(combined)) {
    return { paymentMode: "BBPS_UTILITY", counterpartyKind: "merchant" };
  }
  if (/\b(NET\s*BANKING|NETBANKING|INB)\b/.test(combined)) {
    return { paymentMode: "NET_BANKING", counterpartyKind: "merchant" };
  }
  if (/\bCASH\b/.test(combined)) {
    return { paymentMode: "CASH", counterpartyKind: "merchant" };
  }
  if (isCreditCardStatement || /\bCREDIT\s*CARD\b/.test(combined)) {
    return { paymentMode: "CREDIT_CARD", counterpartyKind: "merchant" };
  }
  if (/\b(POS|ECOM|DEBIT\s*CARD|VISA|MASTERCARD|RUPAY)\b/.test(combined)) {
    return { paymentMode: "DEBIT_CARD", counterpartyKind: "merchant" };
  }

  return {
    paymentMode: isCreditCardStatement ? "CREDIT_CARD" : "UPI",
    counterpartyKind: "merchant",
  };
}
