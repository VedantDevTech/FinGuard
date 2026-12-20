import type {
  DetailedTransactionCategory,
  EssentialObligation,
  RecurringPaymentCandidate,
  Transaction,
} from "@/features/finance/types";
import { normalizeMerchantKey } from "./merchant-normalization";

function daysBetweenIso(d1: string, d2: string): number {
  const [y1 = 2026, m1 = 1, day1 = 1] = d1.slice(0, 10).split("-").map(Number);
  const [y2 = 2026, m2 = 1, day2 = 1] = d2.slice(0, 10).split("-").map(Number);
  const u1 = Date.UTC(y1, m1 - 1, day1);
  const u2 = Date.UTC(y2, m2 - 1, day2);
  return Math.round((u2 - u1) / 86_400_000);
}

function addDaysIso(dateIso: string, addDays: number): string {
  const [y = 2026, m = 1, d = 1] = dateIso.slice(0, 10).split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + addDays));
  return dt.toISOString().slice(0, 10);
}

function inferDefaultDetailedCategoryFromLegacy(
  txn: Transaction
): DetailedTransactionCategory {
  if (txn.detailedCategory) return txn.detailedCategory;
  switch (txn.category) {
    case "salary":
      return "salary";
    case "rent":
      return "rent";
    case "loan_emi":
      return "loan_emi";
    case "utilities":
      return "electricity";
    case "telecom":
      return "internet";
    case "subscriptions":
      return "subscriptions";
    case "insurance":
      return "insurance";
    case "groceries":
      return "groceries";
    case "transportation":
      return "transportation";
    case "dining_cafe":
      return "restaurants";
    case "shopping_ecommerce":
      return "ecommerce";
    default:
      return "other";
  }
}

/**
 * Analyzes transaction history to detect recurring salary inflows, rent, utilities,
 * subscriptions, EMIs, insurance, and repeated merchant commitments WITHOUT automatically
 * mutating or creating mandatory obligation reservations.
 */
export function detectRecurringPayments(
  transactions: Transaction[],
  existingObligations: EssentialObligation[]
): RecurringPaymentCandidate[] {
  const completed = transactions.filter(
    (t) =>
      (t.transactionStatus === undefined ||
        t.transactionStatus === "completed") &&
      t.kind !== "internal_transfer" &&
      t.kind !== "atm_withdrawal" &&
      t.kind !== "refund"
  );

  // Group by (direction + normalizedMerchant)
  const groups = new Map<string, Transaction[]>();
  for (const t of completed) {
    const dir = t.kind === "income" ? "credit" : "debit";
    const key = `${dir}|${t.normalizedMerchant || normalizeMerchantKey(t.merchant)}`;
    const arr = groups.get(key) ?? [];
    arr.push(t);
    groups.set(key, arr);
  }

  const candidates: RecurringPaymentCandidate[] = [];

  for (const [groupKey, list] of groups.entries()) {
    if (list.length < 2) continue;

    // Deduplicate same-day entries when measuring cadence intervals
    const sortedAsc = [...list].sort((a, b) =>
      (a.transactionDateIso ?? a.timestampIso.slice(0, 10)).localeCompare(
        b.transactionDateIso ?? b.timestampIso.slice(0, 10)
      )
    );

    const uniqueDateTxns: Transaction[] = [];
    for (const item of sortedAsc) {
      const d = item.transactionDateIso ?? item.timestampIso.slice(0, 10);
      const prev = uniqueDateTxns[uniqueDateTxns.length - 1];
      const prevD = prev
        ? prev.transactionDateIso ?? prev.timestampIso.slice(0, 10)
        : "";
      if (d !== prevD) {
        uniqueDateTxns.push(item);
      }
    }

    if (uniqueDateTxns.length < 2) continue;

    const gaps: number[] = [];
    for (let i = 1; i < uniqueDateTxns.length; i++) {
      const d1 =
        uniqueDateTxns[i - 1]!.transactionDateIso ??
        uniqueDateTxns[i - 1]!.timestampIso.slice(0, 10);
      const d2 =
        uniqueDateTxns[i]!.transactionDateIso ??
        uniqueDateTxns[i]!.timestampIso.slice(0, 10);
      gaps.push(daysBetweenIso(d1, d2));
    }

    const avgGap = gaps.reduce((s, g) => s + g, 0) / gaps.length;

    let cadence: "monthly" | "weekly" | "quarterly" | null = null;
    let stepDays = 30;

    if (avgGap >= 24 && avgGap <= 37 && gaps.every((g) => g >= 20 && g <= 42)) {
      cadence = "monthly";
      stepDays = 30;
    } else if (
      uniqueDateTxns.length >= 3 &&
      avgGap >= 5.5 &&
      avgGap <= 8.5 &&
      gaps.every((g) => g >= 4 && g <= 10)
    ) {
      cadence = "weekly";
      stepDays = 7;
    } else if (
      avgGap >= 80 &&
      avgGap <= 100 &&
      gaps.every((g) => g >= 75 && g <= 105)
    ) {
      cadence = "quarterly";
      stepDays = 91;
    }

    if (!cadence) continue;

    const amounts = uniqueDateTxns.map((t) => t.amountPaise);
    const minAmountPaise = Math.min(...amounts);
    const maxAmountPaise = Math.max(...amounts);
    const averageAmountPaise = Math.round(
      amounts.reduce((s, a) => s + a, 0) / amounts.length
    );

    // Reject erratic amounts (spread > 45% of mean unless utility/electricity)
    const latest = uniqueDateTxns[uniqueDateTxns.length - 1]!;
    const detailedCat = inferDefaultDetailedCategoryFromLegacy(latest);
    const maxAllowedVariance =
      detailedCat === "electricity" || detailedCat === "water" ? 0.65 : 0.35;

    if (
      averageAmountPaise > 0 &&
      (maxAmountPaise - minAmountPaise) / averageAmountPaise > maxAllowedVariance
    ) {
      continue;
    }

    const amountTightness =
      averageAmountPaise > 0
        ? Math.max(0, 1 - (maxAmountPaise - minAmountPaise) / averageAmountPaise)
        : 0.7;
    const countBoost = Math.min(0.18, (uniqueDateTxns.length - 2) * 0.08);
    const confidence = Number(
      Math.min(0.98, 0.68 + amountTightness * 0.14 + countBoost).toFixed(2)
    );

    const lastDateIso =
      latest.transactionDateIso ?? latest.timestampIso.slice(0, 10);
    const estimatedNextDateIso = addDaysIso(lastDateIso, stepDays);

    const merchantNorm = groupKey.split("|")[1] ?? "";
    const matchedObligation = existingObligations.find((ob) => {
      const obNorm = normalizeMerchantKey(`${ob.title} ${ob.payeeLabel}`);
      return (
        (merchantNorm.length >= 4 && obNorm.includes(merchantNorm)) ||
        latest.linkedObligationId === ob.id
      );
    });

    const minFormatted = `₹${Math.round(minAmountPaise / 100).toLocaleString("en-IN")}`;
    const maxFormatted = `₹${Math.round(maxAmountPaise / 100).toLocaleString("en-IN")}`;
    const rangeText =
      minAmountPaise === maxAmountPaise
        ? minFormatted
        : `${minFormatted}–${maxFormatted}`;

    candidates.push({
      id: `rec-${merchantNorm.replace(/\s+/g, "-").slice(0, 32)}`,
      merchantKey: merchantNorm,
      merchantDisplay: latest.merchant,
      detailedCategory: detailedCat,
      cadence,
      averageAmountPaise,
      minAmountPaise,
      maxAmountPaise,
      occurrenceCount: uniqueDateTxns.length,
      confidence,
      lastDateIso,
      estimatedNextDateIso,
      evidenceSummary: `${uniqueDateTxns.length} ${cadence} occurrences (${rangeText}), last on ${lastDateIso}`,
      alreadyLinkedObligationId: matchedObligation?.id,
      status: matchedObligation ? "confirmed_obligation" : "suggested",
    });
  }

  return candidates.sort((a, b) => b.averageAmountPaise - a.averageAmountPaise);
}
