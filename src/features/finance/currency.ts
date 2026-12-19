/**
 * Integer Paise Financial Arithmetic & Indian Currency Formatting
 *
 * All monetary amounts across FinGuard AI are stored and calculated in
 * integer paise (₹1 = 100 paise) to prevent IEEE-754 floating-point drift.
 */

export type Paise = number;

export const PAISE_PER_RUPEE = 100;

/**
 * Converts a rupee value (integer or decimal) into integer paise.
 */
export function rupeesToPaise(rupees: number): Paise {
  if (!Number.isFinite(rupees)) {
    throw new Error(`Invalid rupee amount: ${rupees}`);
  }
  return Math.round(rupees * PAISE_PER_RUPEE);
}

/**
 * Converts integer paise into decimal rupees (for chart coordinates or inputs).
 */
export function paiseToRupees(paise: Paise): number {
  return Math.round(paise) / PAISE_PER_RUPEE;
}

/**
 * Ensures an amount is a valid safe integer paise value.
 */
export function assertIntegerPaise(paise: Paise, label = "amount"): Paise {
  const normalized = Math.round(paise);
  if (!Number.isSafeInteger(normalized)) {
    throw new Error(`Unsafe integer paise for ${label}: ${paise}`);
  }
  return normalized;
}

/**
 * Formats a non-negative integer string using the Indian numbering system:
 * last 3 digits grouped together, followed by 2-digit groups (lakhs, crores).
 * Example: 150000 -> "1,50,000", 12500000 -> "1,25,00,000"
 */
export function formatIndianDigits(nonNegativeInteger: number): string {
  const raw = Math.trunc(Math.abs(nonNegativeInteger)).toString();
  if (raw.length <= 3) {
    return raw;
  }
  const lastThree = raw.slice(-3);
  const leading = raw.slice(0, -3);
  const groupedLeading = leading.replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${groupedLeading},${lastThree}`;
}

export interface FormatINROptions {
  /** Force showing .00 paise, hide paise, or show only when non-zero ('auto'). Default: 'auto' */
  paiseDisplay?: "always" | "never" | "auto";
  /** Prefix positive non-zero amounts with '+' */
  signed?: boolean;
  /** Compact Indian format for chart axes (e.g. ₹1.5L, ₹25K, ₹1.2Cr) */
  compact?: boolean;
}

/**
 * Formats integer paise into Indian Rupees (₹) with authentic Indian grouping.
 * Examples:
 *   15000000 -> "₹1,50,000"
 *   2000000  -> "₹20,000"
 *   -500000  -> "-₹5,000"
 */
export function formatINR(paise: Paise, options: FormatINROptions = {}): string {
  const { paiseDisplay = "auto", signed = false, compact = false } = options;
  const normalized = Math.round(paise);
  const isNegative = normalized < 0;
  const absPaise = Math.abs(normalized);

  const prefix = isNegative ? "-" : signed && normalized > 0 ? "+" : "";

  if (compact) {
    const absRupees = absPaise / PAISE_PER_RUPEE;
    if (absRupees >= 10_000_000) {
      const crores = (absRupees / 10_000_000).toFixed(2).replace(/\.?0+$/, "");
      return `${prefix}₹${crores}Cr`;
    }
    if (absRupees >= 100_000) {
      const lakhs = (absRupees / 100_000).toFixed(2).replace(/\.?0+$/, "");
      return `${prefix}₹${lakhs}L`;
    }
    if (absRupees >= 1_000) {
      const thousands = (absRupees / 1_000).toFixed(1).replace(/\.0$/, "");
      return `${prefix}₹${thousands}K`;
    }
  }

  const wholeRupees = Math.trunc(absPaise / PAISE_PER_RUPEE);
  const remainderPaise = absPaise % PAISE_PER_RUPEE;
  const formattedWhole = formatIndianDigits(wholeRupees);

  const shouldShowDecimals =
    paiseDisplay === "always" ||
    (paiseDisplay === "auto" && remainderPaise !== 0);

  if (shouldShowDecimals) {
    const paddedPaise = remainderPaise.toString().padStart(2, "0");
    return `${prefix}₹${formattedWhole}.${paddedPaise}`;
  }

  return `${prefix}₹${formattedWhole}`;
}
