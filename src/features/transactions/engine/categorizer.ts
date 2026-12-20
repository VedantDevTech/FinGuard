import { mapDetailedCategoryToLedger } from "@/features/finance/constants";
import type {
  DetailedTransactionCategory,
  EssentialObligation,
  MerchantMemoryRule,
  NeedVsWant,
  PaymentMode,
  SpendingCategory,
  SpendingPurpose,
  TransactionKind,
} from "@/features/finance/types";
import { normalizeMerchantKey } from "./merchant-normalization";

export interface CategorizationOutcome {
  kind: TransactionKind;
  detailedCategory: DetailedTransactionCategory;
  spendingPurpose: SpendingPurpose;
  category: SpendingCategory;
  classification: NeedVsWant;
  confidence: number;
  source:
    | "merchant_rule"
    | "deterministic"
    | "gemini_ai"
    | "user_confirmed"
    | "uncategorized";
  linkedObligationId?: string;
}

interface DeterministicRule {
  pattern: RegExp;
  detailedCategory: DetailedTransactionCategory;
  spendingPurpose: SpendingPurpose;
  direction?: "debit" | "credit";
  confidence: number;
}

const DETERMINISTIC_RULES: DeterministicRule[] = [
  // Credits / Income / Refunds
  {
    pattern: /\b(salary|payroll|stipend|monthly\s*pay|sal\s*cr)\b/i,
    detailedCategory: "salary",
    spendingPurpose: "essential",
    direction: "credit",
    confidence: 0.96,
  },
  {
    pattern: /\b(freelance|upwork|fiverr|consulting\s*fee|retainer|client\s*payout)\b/i,
    detailedCategory: "freelance_income",
    spendingPurpose: "business",
    direction: "credit",
    confidence: 0.9,
  },
  {
    pattern: /\b(refund|reversal|cashback|rev[-/\s]|credit\s*adj)\b/i,
    detailedCategory: "refund",
    spendingPurpose: "essential",
    direction: "credit",
    confidence: 0.94,
  },
  // Transfers, Investments & Repayments
  {
    pattern: /\b(atm|cash\s*wdl|nfs\s*cash)\b/i,
    detailedCategory: "atm_withdrawal",
    spendingPurpose: "internal_transfer",
    direction: "debit",
    confidence: 0.97,
  },
  {
    pattern: /\b(self\s*transfer|own\s*account|internal\s*transfer|sweep)\b/i,
    detailedCategory: "bank_transfer",
    spendingPurpose: "internal_transfer",
    confidence: 0.95,
  },
  {
    pattern: /\b(cred\s*club|credit\s*card\s*bill|cc\s*payment|billdesk\s*cc|hdfc\s*cc\s*pay|icici\s*cc\s*pay|sbi\s*card\s*pay)\b/i,
    detailedCategory: "credit_card_repayment",
    spendingPurpose: "debt_repayment",
    direction: "debit",
    confidence: 0.95,
  },
  {
    pattern: /\b(zerodha|groww|kuvera|coin\s*by\s*zerodha|ppfas|mutual\s*fund|nippon\s*mf|hdfc\s*mf|sbi\s*mf|sip\s*dr|nps\s*trust)\b/i,
    detailedCategory: "investment",
    spendingPurpose: "investment",
    direction: "debit",
    confidence: 0.94,
  },
  {
    pattern: /\b(rd\s*installment|recurring\s*deposit|fd\s*booking|emergency\s*vault|goal\s*transfer)\b/i,
    detailedCategory: "savings_transfer",
    spendingPurpose: "savings",
    direction: "debit",
    confidence: 0.92,
  },
  // Essential Housing, EMIs, Bills & Utilities
  {
    pattern: /\b(house\s*rent|home\s*rent|monthly\s*rent|landlord|nobroker\s*rent|rent\s*transfer)\b/i,
    detailedCategory: "rent",
    spendingPurpose: "essential",
    direction: "debit",
    confidence: 0.94,
  },
  {
    pattern: /\b(loan\s*emi|nach.*emi|bajaj\s*finance|hdfc\s*loan|sbi\s*loan|icici\s*loan|tata\s*capital|home\s*loan|auto\s*loan|edu\s*loan)\b/i,
    detailedCategory: "loan_emi",
    spendingPurpose: "debt_repayment",
    direction: "debit",
    confidence: 0.95,
  },
  {
    pattern: /\b(bescom|msedcl|mahadiscom|tata\s*power|adani\s*elec|cesc|tneb|bses|electricity|eb\s*bill)\b/i,
    detailedCategory: "electricity",
    spendingPurpose: "essential",
    direction: "debit",
    confidence: 0.95,
  },
  {
    pattern: /\b(bwssb|mcgm\s*water|delhi\s*jal|water\s*bill|tanker\s*water)\b/i,
    detailedCategory: "water",
    spendingPurpose: "essential",
    direction: "debit",
    confidence: 0.93,
  },
  {
    pattern: /\b(act\s*fibernet|jiofiber|airtel\s*xstream|hathway|broadband|wifi\s*bill)\b/i,
    detailedCategory: "internet",
    spendingPurpose: "essential",
    direction: "debit",
    confidence: 0.93,
  },
  {
    pattern: /\b(jio\s*prepaid|jio\s*recharge|airtel\s*prepaid|airtel\s*mobile|vi\s*recharge|bsnl\s*mobile|mobile\s*recharge)\b/i,
    detailedCategory: "mobile_recharge",
    spendingPurpose: "essential",
    direction: "debit",
    confidence: 0.92,
  },
  {
    pattern: /\b(lic\s*of\s*india|hdfc\s*ergo|star\s*health|icici\s*lombard|max\s*life|hdfc\s*life|acko|digit\s*insurance|policybazaar)\b/i,
    detailedCategory: "insurance",
    spendingPurpose: "essential",
    direction: "debit",
    confidence: 0.94,
  },
  // Daily Living, Food & Micro-spends
  {
    pattern: /\b(dmart|avenue\s*supermarts|bigbasket|blinkit|zepto|swiggy\s*instamart|ratnadeep|reliance\s*fresh|reliance\s*smart|more\s*supermarket|nature\s*basket|kirana|provisions|milk\s*basket|nandini\s*milk|amul\s*parlour)\b/i,
    detailedCategory: "groceries",
    spendingPurpose: "essential",
    direction: "debit",
    confidence: 0.92,
  },
  {
    pattern: /\b(chai\s*point|chaayos|yewale\s*amruttulya|chaha|tea\s*stall|tapri|snacks|bakery|iyengar\s*bakery|theobroma|haldiram)\b/i,
    detailedCategory: "tea_snacks",
    spendingPurpose: "discretionary",
    direction: "debit",
    confidence: 0.9,
  },
  {
    pattern: /\b(darshini|taaza\s*thindi|rameshwaram\s*cafe|mtr\s*1924|udupi|idli|dosa|breakfast|poha|tiffin\s*centre)\b/i,
    detailedCategory: "breakfast",
    spendingPurpose: "essential",
    direction: "debit",
    confidence: 0.88,
  },
  {
    pattern: /\b(canteen|cafeteria|college\s*mess|office\s*cafeteria|compass\s*group|sodexo)\b/i,
    detailedCategory: "canteen",
    spendingPurpose: "essential",
    direction: "debit",
    confidence: 0.91,
  },
  {
    pattern: /\b(swiggy|zomato|eatclub|box8|rebel\s*foods|dominos\s*online)\b/i,
    detailedCategory: "food_delivery",
    spendingPurpose: "discretionary",
    direction: "debit",
    confidence: 0.94,
  },
  {
    pattern: /\b(third\s*wave\s*coffee|starbucks|blue\s*tokai|truffles|barbeque\s*nation|mcdonalds|kfc|burger\s*king|pizza\s*hut|restaurant|bistro|diner)\b/i,
    detailedCategory: "restaurants",
    spendingPurpose: "discretionary",
    direction: "debit",
    confidence: 0.9,
  },
  // Transport, Fuel & Travel
  {
    pattern: /\b(indian\s*oil|iocl|hpcl|hindustan\s*petroleum|bpcl|bharat\s*petroleum|shell\s*petrol|nayara\s*energy|petrol\s*pump|fuel\s*station)\b/i,
    detailedCategory: "fuel",
    spendingPurpose: "essential",
    direction: "debit",
    confidence: 0.94,
  },
  {
    pattern: /\b(bmtc|dmrc|mumbai\s*metro|pune\s*metro|namma\s*metro|uber|ola\s*cabs|rapido|namma\s*yatri|fastag|nhai|chalo\s*bus)\b/i,
    detailedCategory: "transportation",
    spendingPurpose: "essential",
    direction: "debit",
    confidence: 0.92,
  },
  {
    pattern: /\b(irctc|indigo|air\s*india|akasa|vistara|makemytrip|goibibo|cleartrip|redbus|airbnb|oyo|taj\s*hotels)\b/i,
    detailedCategory: "travel",
    spendingPurpose: "discretionary",
    direction: "debit",
    confidence: 0.92,
  },
  // Shopping, E-Commerce, Entertainment, Subscriptions, Health, Education
  {
    pattern: /\b(amazon|flipkart|myntra|ajio|nykaa|meesho|tatacliq)\b/i,
    detailedCategory: "ecommerce",
    spendingPurpose: "discretionary",
    direction: "debit",
    confidence: 0.91,
  },
  {
    pattern: /\b(zara|uniqlo|westside|pantaloons|decathlon|croma|reliance\s*digital|vijay\s*sales|titan|lifestyle\s*stores)\b/i,
    detailedCategory: "shopping",
    spendingPurpose: "discretionary",
    direction: "debit",
    confidence: 0.9,
  },
  {
    pattern: /\b(bookmyshow|pvr\s*inox|imax|wonderla|district\s*by\s*zomato|steam\s*games|playstation)\b/i,
    detailedCategory: "entertainment",
    spendingPurpose: "discretionary",
    direction: "debit",
    confidence: 0.92,
  },
  {
    pattern: /\b(netflix|spotify|youtube\s*premium|apple\s*services|icloud|disney\s*hotstar|jiocinema|sonyliv|amazon\s*prime|openai|claude|canva|adobe|microsoft\s*365|google\s*one)\b/i,
    detailedCategory: "subscriptions",
    spendingPurpose: "discretionary",
    direction: "debit",
    confidence: 0.95,
  },
  {
    pattern: /\b(apollo\s*pharmacy|medplus|pharmeasy|tata\s*1mg|practo|manipal\s*hospital|fortis|aster\s*clinic|dental|diagnostics|cult\.?fit)\b/i,
    detailedCategory: "healthcare",
    spendingPurpose: "essential",
    direction: "debit",
    confidence: 0.92,
  },
  {
    pattern: /\b(coursera|udemy|unacademy|college\s*fee|tuition|school\s*fee|university|upgrad|scaler)\b/i,
    detailedCategory: "education",
    spendingPurpose: "essential",
    direction: "debit",
    confidence: 0.92,
  },
];

function deriveTransactionKind(
  direction: "debit" | "credit",
  detailedCategory: DetailedTransactionCategory,
  paymentMode: PaymentMode,
  linkedObligationId?: string
): TransactionKind {
  if (direction === "credit") {
    if (detailedCategory === "refund") return "refund";
    if (
      detailedCategory === "bank_transfer" ||
      paymentMode === "INTERNAL_TRANSFER"
    ) {
      return "internal_transfer";
    }
    return "income";
  }

  if (
    detailedCategory === "atm_withdrawal" ||
    paymentMode === "ATM_WITHDRAWAL"
  ) {
    return "atm_withdrawal";
  }
  if (
    detailedCategory === "bank_transfer" ||
    detailedCategory === "savings_transfer" ||
    paymentMode === "INTERNAL_TRANSFER"
  ) {
    return "internal_transfer";
  }
  if (detailedCategory === "credit_card_repayment") {
    return "credit_card_repayment";
  }
  if (linkedObligationId) {
    return "obligation_payment";
  }
  return "expense";
}

function matchExistingObligation(
  merchant: string,
  description: string,
  detailedCategory: DetailedTransactionCategory,
  amountPaise: number,
  obligations: EssentialObligation[]
): string | undefined {
  if (obligations.length === 0) return undefined;
  const hay = `${merchant} ${description}`.toLowerCase();

  for (const ob of obligations) {
    const unpaid = Math.max(0, ob.allocatedPaise - ob.paidPaise);
    if (unpaid <= 0) continue;

    const payeeNorm = normalizeMerchantKey(ob.payeeLabel);
    const titleNorm = normalizeMerchantKey(ob.title);

    const exactPayeeHit =
      (payeeNorm.length >= 4 && hay.includes(payeeNorm)) ||
      (titleNorm.length >= 4 && hay.includes(titleNorm));

    const categoryMatch =
      (detailedCategory === "rent" && ob.category === "rent") ||
      (detailedCategory === "loan_emi" && ob.category === "loan_emi") ||
      (detailedCategory === "electricity" &&
        (ob.category === "electricity" || ob.category === "utilities")) ||
      (detailedCategory === "credit_card_repayment" &&
        ob.category === "credit_card_due");

    const closeAmount =
      Math.abs(ob.allocatedPaise - amountPaise) <=
      Math.max(10_000, ob.allocatedPaise * 0.05);

    if (exactPayeeHit || (categoryMatch && closeAmount)) {
      return ob.id;
    }
  }
  return undefined;
}

/**
 * Multi-tier deterministic transaction categorizer:
 * 1. User-defined personalized MerchantMemoryRule[] (highest priority)
 * 2. Deterministic Indian merchant/narration pattern engine
 * 3. Leaves ambiguous business names (e.g. "RAMESH ENTERPRISES") as `other` + `unknown`
 *    with low confidence so Gemini or user merchant-memory confirmation classifies them
 *    without making unfair assumptions.
 */
export function categorizeTransactionDeterministic(params: {
  merchant: string;
  normalizedMerchant: string;
  description: string;
  direction: "debit" | "credit";
  amountPaise: number;
  paymentMode: PaymentMode;
  merchantRules?: MerchantMemoryRule[];
  obligations?: EssentialObligation[];
}): CategorizationOutcome {
  const {
    merchant,
    normalizedMerchant,
    description,
    direction,
    amountPaise,
    paymentMode,
    merchantRules = [],
    obligations = [],
  } = params;

  const merchantNorm = normalizedMerchant || normalizeMerchantKey(merchant);
  const fullText = `${merchant} ${description}`.trim();

  // Tier 1: Personalized User Merchant Memory Rules
  for (const rule of merchantRules) {
    if (!rule.enabled) continue;
    const rulePatternNorm = normalizeMerchantKey(rule.merchantPattern);
    if (!rulePatternNorm) continue;

    if (
      merchantNorm === rulePatternNorm ||
      merchantNorm.includes(rulePatternNorm) ||
      fullText.toLowerCase().includes(rulePatternNorm)
    ) {
      const mapped = mapDetailedCategoryToLedger(
        rule.detailedCategory,
        rule.spendingPurpose
      );
      const linkedOb =
        direction === "debit"
          ? matchExistingObligation(
              merchant,
              description,
              rule.detailedCategory,
              amountPaise,
              obligations
            )
          : undefined;
      return {
        kind: deriveTransactionKind(
          direction,
          rule.detailedCategory,
          paymentMode,
          linkedOb
        ),
        detailedCategory: rule.detailedCategory,
        spendingPurpose: rule.spendingPurpose,
        category: mapped.category,
        classification: mapped.classification,
        confidence: 0.99,
        source: "merchant_rule",
        linkedObligationId: linkedOb,
      };
    }
  }

  // Payment-mode structural shortcuts
  if (paymentMode === "ATM_WITHDRAWAL" && direction === "debit") {
    const mapped = mapDetailedCategoryToLedger("atm_withdrawal");
    return {
      kind: "atm_withdrawal",
      detailedCategory: "atm_withdrawal",
      spendingPurpose: "internal_transfer",
      category: mapped.category,
      classification: mapped.classification,
      confidence: 0.98,
      source: "deterministic",
    };
  }

  if (paymentMode === "INTERNAL_TRANSFER") {
    const mapped = mapDetailedCategoryToLedger("bank_transfer");
    return {
      kind: "internal_transfer",
      detailedCategory: "bank_transfer",
      spendingPurpose: "internal_transfer",
      category: mapped.category,
      classification: mapped.classification,
      confidence: 0.96,
      source: "deterministic",
    };
  }

  // Tier 2: Deterministic Keyword & Merchant Dictionary
  for (const rule of DETERMINISTIC_RULES) {
    if (rule.direction && rule.direction !== direction) continue;
    if (rule.pattern.test(fullText)) {
      const mapped = mapDetailedCategoryToLedger(
        rule.detailedCategory,
        rule.spendingPurpose
      );
      const linkedOb =
        direction === "debit"
          ? matchExistingObligation(
              merchant,
              description,
              rule.detailedCategory,
              amountPaise,
              obligations
            )
          : undefined;

      return {
        kind: deriveTransactionKind(
          direction,
          rule.detailedCategory,
          paymentMode,
          linkedOb
        ),
        detailedCategory: rule.detailedCategory,
        spendingPurpose: rule.spendingPurpose,
        category: mapped.category,
        classification: mapped.classification,
        confidence: rule.confidence,
        source: "deterministic",
        linkedObligationId: linkedOb,
      };
    }
  }

  // Check if an incoming credit without "salary" keyword matches none -> generic credit vs uncategorized debit
  if (direction === "credit") {
    return {
      kind: "income",
      detailedCategory: "other",
      spendingPurpose: "unknown",
      category: "refund",
      classification: "income_inflow",
      confidence: 0.45,
      source: "uncategorized",
      linkedObligationId: undefined,
    };
  }

  // Ambiguous debit (e.g. "RAMESH ENTERPRISES") — do NOT guess unnecessary spending
  const linkedOb = matchExistingObligation(
    merchant,
    description,
    "other",
    amountPaise,
    obligations
  );
  const mapped = mapDetailedCategoryToLedger("other", "unknown");

  return {
    kind: deriveTransactionKind(direction, "other", paymentMode, linkedOb),
    detailedCategory: "other",
    spendingPurpose: "unknown",
    category: mapped.category,
    classification: mapped.classification,
    confidence: 0.35,
    source: "uncategorized",
    linkedObligationId: linkedOb,
  };
}
