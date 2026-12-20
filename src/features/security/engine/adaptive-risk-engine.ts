import { formatINR, rupeesToPaise } from "@/features/finance/currency";
import type { RiskSeverityTier, Transaction } from "@/features/finance/types";
import type { SecurityPreferences } from "@/features/inbox/types";
import { normalizeMerchantKey } from "@/features/transactions/engine/merchant-normalization";

export const DEFAULT_SECURITY_PREFERENCES: SecurityPreferences = {
  nightWindowStartHour: 23, // 11:00 PM IST
  nightWindowEndHour: 6, // 06:00 AM IST
  nightTransactionThresholdPaise: rupeesToPaise(2_000),
  largeTransactionThresholdPaise: rupeesToPaise(20_000),
  unknownBeneficiaryThresholdPaise: rupeesToPaise(5_000),
  rapidTransactionCountThreshold: 5,
  rapidTransactionWindowMinutes: 2,
  sleepGuardEnabled: true,
  sleepWindowStartHour: 23,
  sleepWindowEndHour: 6,
  sleepGuardAlertThresholdPaise: rupeesToPaise(1_500),
  microTransactionThresholdPaise: rupeesToPaise(50),
  creditCardSpikeThresholdPaise: rupeesToPaise(15_000),
  updatedAtIso: "2026-12-20T00:00:00.000Z",
};

function isHourInsideNightWindow(
  hour: number,
  startHour: number,
  endHour: number
): boolean {
  if (startHour === endHour) return false;
  if (startHour > endHour) {
    // Overnight wrap (e.g. 23:00 -> 06:00)
    return hour >= startHour || hour < endHour;
  }
  return hour >= startHour && hour < endHour;
}

function parseTimestampEpochSeconds(
  dateIso: string | undefined,
  timeStr: string | undefined,
  hasExplicitTime: boolean
): number | null {
  if (!dateIso || !hasExplicitTime || !timeStr) return null;
  const [y = 2026, m = 1, d = 1] = dateIso.slice(0, 10).split("-").map(Number);
  const [hh = 0, mm = 0, ss = 0] = timeStr.split(":").map(Number);
  if ([y, m, d, hh, mm, ss].some((v) => Number.isNaN(v))) return null;
  return Math.floor(Date.UTC(y, m - 1, d, hh, mm, ss) / 1000);
}

export interface AdaptiveRiskEvaluation {
  riskScore: number;
  riskTier: RiskSeverityTier;
  riskFactors: string[];
  evidenceNotes: string[];
  limitationsNote: string;
}

/**
 * Explainable rule-based adaptive transaction risk evaluator.
 * - Strictly skips time-of-day checks when `hasExplicitTime` is false.
 * - Uses user-configurable thresholds (`SecurityPreferences`) and personal history.
 * - Never describes heuristic scores as calibrated fraud probabilities or bank-blocking guarantees.
 */
export function evaluateAdaptiveTransactionRisk(params: {
  candidate: {
    id?: string;
    direction: "debit" | "credit";
    amountPaise: number;
    merchant: string;
    normalizedMerchant?: string;
    transactionDateIso?: string;
    transactionTime?: string;
    hasExplicitTime: boolean;
    paymentMode?: string;
    currency?: string;
    detailedCategory?: string;
  };
  existingTransactions: Transaction[];
  preferences?: SecurityPreferences;
}): AdaptiveRiskEvaluation {
  const {
    candidate,
    existingTransactions,
    preferences = DEFAULT_SECURITY_PREFERENCES,
  } = params;

  const limitationsNote =
    "Rule-based heuristic indicator from recorded workspace data—not a calibrated fraud probability. FinGuard AI cannot block payments executed in external banking or UPI apps.";

  if (candidate.direction !== "debit" || candidate.amountPaise <= 0) {
    return {
      riskScore: 0,
      riskTier: "low",
      riskFactors: [],
      evidenceNotes: [],
      limitationsNote,
    };
  }

  let score = 0;
  const riskFactors: string[] = [];
  const evidenceNotes: string[] = [];

  const merchNorm =
    candidate.normalizedMerchant || normalizeMerchantKey(candidate.merchant);

  const priorDebits = existingTransactions.filter(
    (t) =>
      t.id !== candidate.id &&
      (t.kind === "expense" || t.kind === "obligation_payment") &&
      (!t.transactionStatus || t.transactionStatus === "completed")
  );

  const knownMerchants = new Set(
    priorDebits.map(
      (t) => t.normalizedMerchant || normalizeMerchantKey(t.merchant)
    )
  );

  const isScheduledCommitment =
    candidate.detailedCategory === "rent" ||
    candidate.detailedCategory === "loan_emi" ||
    candidate.detailedCategory === "credit_card_repayment" ||
    candidate.detailedCategory === "bank_transfer" ||
    candidate.detailedCategory === "savings_transfer";

  // 1. Night monitoring & Sleep Guard window check — STRICTLY ONLY when explicit clock timestamp is present!
  if (candidate.hasExplicitTime && candidate.transactionTime) {
    const hour = Number(candidate.transactionTime.split(":")[0]);
    const sleepEnabled = preferences.sleepGuardEnabled ?? true;
    const effStart = sleepEnabled
      ? (preferences.sleepWindowStartHour ?? preferences.nightWindowStartHour)
      : preferences.nightWindowStartHour;
    const effEnd = sleepEnabled
      ? (preferences.sleepWindowEndHour ?? preferences.nightWindowEndHour)
      : preferences.nightWindowEndHour;
    const effThreshold = sleepEnabled
      ? Math.min(
          preferences.nightTransactionThresholdPaise,
          preferences.sleepGuardAlertThresholdPaise ??
            preferences.nightTransactionThresholdPaise
        )
      : preferences.nightTransactionThresholdPaise;

    if (
      !Number.isNaN(hour) &&
      isHourInsideNightWindow(hour, effStart, effEnd) &&
      candidate.amountPaise >= effThreshold
    ) {
      score += 38;
      riskFactors.push(
        `${sleepEnabled ? "Sleep Guard" : "Unusual"} night-window payment at ${candidate.transactionTime.slice(0, 5)} IST (≥ ${formatINR(effThreshold)} threshold)`
      );
      evidenceNotes.push(
        `Active Sleep Guard / night monitoring window: ${String(effStart).padStart(2, "0")}:00–${String(effEnd).padStart(2, "0")}:00 IST (advisory monitoring only)`
      );
    }
  }

  // 2. Abnormally large payment threshold
  if (
    !isScheduledCommitment &&
    candidate.amountPaise >= preferences.largeTransactionThresholdPaise
  ) {
    score += 36;
    riskFactors.push(
      `Large payment (${formatINR(candidate.amountPaise)}) exceeds your ${formatINR(preferences.largeTransactionThresholdPaise)} alert threshold`
    );
  }

  // 3. First-time beneficiary above unknown-beneficiary threshold
  if (
    !knownMerchants.has(merchNorm) &&
    !isScheduledCommitment &&
    candidate.amountPaise >= preferences.unknownBeneficiaryThresholdPaise
  ) {
    score += 26;
    riskFactors.push(
      `First-time beneficiary "${candidate.merchant}" above ${formatINR(preferences.unknownBeneficiaryThresholdPaise)} threshold`
    );
  }

  // 4. Rapid consecutive transactions & Split-payment structuring (e.g. repeated ₹4,900 payments just below ₹5,000)
  const candEpoch = parseTimestampEpochSeconds(
    candidate.transactionDateIso,
    candidate.transactionTime,
    candidate.hasExplicitTime
  );
  const windowSecs = preferences.rapidTransactionWindowMinutes * 60;

  if (candEpoch !== null) {
    const rapidPeers = priorDebits.filter((p) => {
      const pEpoch = parseTimestampEpochSeconds(
        p.transactionDateIso ?? p.timestampIso.slice(0, 10),
        p.transactionTime,
        Boolean(p.hasExplicitTime)
      );
      return pEpoch !== null && Math.abs(candEpoch - pEpoch) <= windowSecs;
    });

    if (rapidPeers.length + 1 >= preferences.rapidTransactionCountThreshold) {
      score += 42;
      riskFactors.push(
        `Rapid burst: ${rapidPeers.length + 1} debits within ${preferences.rapidTransactionWindowMinutes} minutes`
      );
    }

    // Split-payment pattern: 2+ payments within 15 minutes clustering 85%–99.9% below a round threshold (₹5,000 / ₹20,000)
    const splitPeers = priorDebits.filter((p) => {
      const pEpoch = parseTimestampEpochSeconds(
        p.transactionDateIso ?? p.timestampIso.slice(0, 10),
        p.transactionTime,
        Boolean(p.hasExplicitTime)
      );
      return pEpoch !== null && Math.abs(candEpoch - pEpoch) <= 900;
    });

    const isJustUnderThreshold =
      (candidate.amountPaise >= Math.round(preferences.unknownBeneficiaryThresholdPaise * 0.85) &&
        candidate.amountPaise < preferences.unknownBeneficiaryThresholdPaise) ||
      (candidate.amountPaise >= Math.round(preferences.largeTransactionThresholdPaise * 0.85) &&
        candidate.amountPaise < preferences.largeTransactionThresholdPaise);

    const sameAmountSplitPeers = splitPeers.filter(
      (p) => Math.abs(p.amountPaise - candidate.amountPaise) <= 20_000
    );

    if (sameAmountSplitPeers.length >= 1 && (isJustUnderThreshold || sameAmountSplitPeers.length >= 2)) {
      score += 44;
      riskFactors.push(
        `Split-payment velocity pattern: ${sameAmountSplitPeers.length + 1} closely timed ${formatINR(candidate.amountPaise)} debits within 15 minutes`
      );
    }
  } else if (candidate.transactionDateIso) {
    // Date-only split/micro check without inventing time-of-day
    const sameDaySameMerch = priorDebits.filter(
      (p) =>
        (p.transactionDateIso ?? p.timestampIso.slice(0, 10)) ===
          candidate.transactionDateIso &&
        (p.normalizedMerchant || normalizeMerchantKey(p.merchant)) === merchNorm
    );
    if (sameDaySameMerch.length >= 3 && candidate.amountPaise <= 5_000 && candidate.detailedCategory !== "tea_snacks") {
      score += 35;
      riskFactors.push(
        `Multiple small charges (${sameDaySameMerch.length + 1}x) to "${candidate.merchant}" on ${candidate.transactionDateIso}`
      );
    }
  }

  // 5. Unexpected international payment & Unusual Credit Card Activity
  if (
    candidate.paymentMode === "INTERNATIONAL_CARD" ||
    (candidate.currency && candidate.currency.toUpperCase() !== "INR")
  ) {
    score += 40;
    riskFactors.push(
      `International / foreign-currency transaction (${candidate.currency ?? "INTL"})`
    );
  } else if (
    candidate.paymentMode === "CREDIT_CARD" &&
    candidate.amountPaise >=
      (preferences.creditCardSpikeThresholdPaise ?? rupeesToPaise(15_000))
  ) {
    score += 32;
    riskFactors.push(
      `Unusual credit card activity (${formatINR(candidate.amountPaise)}) above card spike threshold`
    );
  }

  // 5B. Suspicious repeated micro-transactions (card-testing probes ≤ ₹50)
  const microLimit = preferences.microTransactionThresholdPaise ?? rupeesToPaise(50);
  if (
    candidate.amountPaise > 0 &&
    candidate.amountPaise <= microLimit &&
    candidate.detailedCategory !== "tea_snacks"
  ) {
    const recentMicroPeers = priorDebits.filter(
      (p) =>
        p.amountPaise <= microLimit &&
        (p.transactionDateIso ?? p.timestampIso.slice(0, 10)) ===
          candidate.transactionDateIso
    );
    if (recentMicroPeers.length >= 2) {
      score += 38;
      riskFactors.push(
        `Suspicious repeated micro-transactions (${recentMicroPeers.length + 1} charges ≤ ${formatINR(microLimit)})`
      );
    }
  }

  // 6. Deviation from personal historical median (> 5x personal median when >= 5 prior debits exist)
  if (priorDebits.length >= 5 && !isScheduledCommitment) {
    const sorted = priorDebits.map((p) => p.amountPaise).sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
    if (median > 0 && candidate.amountPaise >= median * 6 && candidate.amountPaise >= rupeesToPaise(5_000)) {
      score += 18;
      riskFactors.push(
        `Amount is ${(candidate.amountPaise / median).toFixed(1)}× higher than your typical transaction (${formatINR(median)})`
      );
    }
  }

  const finalScore = Math.min(98, score);
  const riskTier: RiskSeverityTier =
    finalScore >= 70
      ? "high"
      : finalScore >= 35
        ? "review_recommended"
        : "low";

  return {
    riskScore: finalScore,
    riskTier,
    riskFactors,
    evidenceNotes,
    limitationsNote,
  };
}
