import { mapDetailedCategoryToLedger } from "@/features/finance/constants";
import type { Paise } from "@/features/finance/currency";
import type {
  FinancialLedgerState,
  ImportBatchSummary,
  RiskSeverityTier,
  Transaction,
} from "@/features/finance/types";
import type {
  BalanceReconciliationMode,
  ImportReviewMetrics,
  StagedImportTransaction,
} from "../types";
import { normalizeMerchantKey } from "./merchant-normalization";

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function getDirectionFromExistingTxn(txn: Transaction): "debit" | "credit" {
  return txn.kind === "income" || txn.kind === "refund" ? "credit" : "debit";
}

function getDateOnlyFromExistingTxn(txn: Transaction): string {
  return txn.transactionDateIso ?? txn.timestampIso.slice(0, 10);
}

function parseMinutesSinceMidnight(timeStr?: string): number | null {
  if (!timeStr) return null;
  const parts = timeStr.split(":").map(Number);
  if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) {
    return null;
  }
  return parts[0]! * 60 + parts[1]!;
}

/**
 * Evaluates duplicate evidence AND explainable multi-factor risk indicators
 * for staged import rows against the user's existing ledger transactions.
 */
export function evaluateDuplicateAndRiskSignals(params: {
  rows: StagedImportTransaction[];
  existingTransactions: Transaction[];
  targetAccountOrCardId: string;
  monthlyNetSalaryPaise?: Paise;
}): StagedImportTransaction[] {
  const {
    rows,
    existingTransactions,
    targetAccountOrCardId,
    monthlyNetSalaryPaise = 0,
  } = params;

  // Build existing ledger indexes scoped to the target account/card
  const scopedExisting = existingTransactions.filter(
    (t) =>
      t.sourceAccountId === targetAccountOrCardId ||
      t.creditCardId === targetAccountOrCardId ||
      t.destinationAccountId === targetAccountOrCardId
  );

  const existingRefMap = new Map<string, string>();
  const existingBalanceTupleMap = new Map<string, string>();
  const existingFuzzyCountMap = new Map<string, string[]>();
  const knownMerchants = new Set<string>();

  const historicalDebitAmounts: number[] = [];

  for (const t of existingTransactions) {
    knownMerchants.add(
      t.normalizedMerchant || normalizeMerchantKey(t.merchant)
    );
    if (t.kind === "expense" && t.amountPaise > 0) {
      historicalDebitAmounts.push(t.amountPaise);
    }
  }

  for (const t of scopedExisting) {
    const dir = getDirectionFromExistingTxn(t);
    const dateIso = getDateOnlyFromExistingTxn(t);
    const merchNorm = t.normalizedMerchant || normalizeMerchantKey(t.merchant);

    const ref = (t.transactionReference || t.upiReference || "").trim();
    if (ref.length >= 4) {
      existingRefMap.set(
        `${ref.toLowerCase()}|${dir}|${t.amountPaise}`,
        t.id
      );
    }

    if (typeof t.runningBalancePaise === "number") {
      existingBalanceTupleMap.set(
        `${dateIso}|${dir}|${t.amountPaise}|${t.runningBalancePaise}|${merchNorm}`,
        t.id
      );
    }

    const fuzzyKey = `${dateIso}|${dir}|${t.amountPaise}|${merchNorm}`;
    const list = existingFuzzyCountMap.get(fuzzyKey) ?? [];
    list.push(t.id);
    existingFuzzyCountMap.set(fuzzyKey, list);
  }

  // Compute personal median debit for behavioral deviation scoring
  const sortedDebits = [...historicalDebitAmounts].sort((a, b) => a - b);
  const medianDebitPaise =
    sortedDebits.length >= 4
      ? sortedDebits[Math.floor(sortedDebits.length / 2)]!
      : 150_000; // ₹1,500 fallback baseline

  const highValueThresholdPaise = Math.max(
    2_500_000, // ₹25,000
    monthlyNetSalaryPaise > 0 ? Math.round(monthlyNetSalaryPaise * 0.25) : 0,
    medianDebitPaise * 6
  );

  // Track intra-file references and fuzzy counts
  const seenInBatchRefs = new Set<string>();
  const consumedExistingFuzzyCounts = new Map<string, number>();
  const seenInBatchNoRefNoBal = new Map<string, number>();

  // Pre-scan batch for rapid micro-charges or rapid consecutive bursts on same date
  const batchByDate = new Map<string, StagedImportTransaction[]>();
  for (const r of rows) {
    const arr = batchByDate.get(r.transactionDateIso) ?? [];
    arr.push(r);
    batchByDate.set(r.transactionDateIso, arr);
  }

  return rows.map((row) => {
    const ref = (row.transactionReference || row.upiReference || "").trim();
    const merchNorm =
      row.normalizedMerchant || normalizeMerchantKey(row.merchant);
    const fuzzyKey = `${row.transactionDateIso}|${row.direction}|${row.amountPaise}|${merchNorm}`;

    let duplicateStatus = row.duplicateStatus;
    let duplicateReason: string | undefined;
    let matchedExistingTransactionId: string | undefined;
    let includeInImport = row.transactionStatus === "completed";

    // 1. Exact Reference Match (Existing Ledger or Intra-File)
    if (ref.length >= 4) {
      const refKey = `${ref.toLowerCase()}|${row.direction}|${row.amountPaise}`;
      const existingHit = existingRefMap.get(refKey);
      if (existingHit) {
        duplicateStatus = "confirmed_duplicate";
        duplicateReason = `Exact reference match (${ref}) already exists in this account.`;
        matchedExistingTransactionId = existingHit;
        includeInImport = false;
      } else if (seenInBatchRefs.has(refKey)) {
        duplicateStatus = "confirmed_duplicate";
        duplicateReason = `Duplicate reference (${ref}) repeated inside the same statement.`;
        includeInImport = false;
      } else {
        seenInBatchRefs.add(refKey);
        duplicateStatus = "unique";
      }
    } else if (typeof row.runningBalancePaise === "number") {
      // 2. Statement Running-Balance + Date + Amount + Merchant Tuple Match (handles overlapping statements!)
      const balTuple = `${row.transactionDateIso}|${row.direction}|${row.amountPaise}|${row.runningBalancePaise}|${merchNorm}`;
      const existingBalHit = existingBalanceTupleMap.get(balTuple);
      if (existingBalHit) {
        duplicateStatus = "confirmed_duplicate";
        duplicateReason =
          "Matches an already-imported statement entry with identical date, amount, merchant, and running balance.";
        matchedExistingTransactionId = existingBalHit;
        includeInImport = false;
      } else {
        duplicateStatus = "unique";
      }
    } else {
      // 3. No Reference and No Running Balance:
      //    - If existing ledger already has identical date+dir+amount+merchant, flag/skip carefully
      //    - Within the same statement, two ₹20 tea payments on the same day are kept included,
      //      marked `possible_duplicate_review` so legitimate repeat purchases are never silently lost!
      const existingMatches = existingFuzzyCountMap.get(fuzzyKey) ?? [];
      const usedCount = consumedExistingFuzzyCounts.get(fuzzyKey) ?? 0;

      if (usedCount < existingMatches.length) {
        consumedExistingFuzzyCounts.set(fuzzyKey, usedCount + 1);
        duplicateStatus = "confirmed_duplicate";
        duplicateReason =
          "Identical date, merchant, direction, and amount already recorded for this account.";
        matchedExistingTransactionId = existingMatches[usedCount];
        includeInImport = false;
      } else {
        const batchSeen = seenInBatchNoRefNoBal.get(fuzzyKey) ?? 0;
        seenInBatchNoRefNoBal.set(fuzzyKey, batchSeen + 1);
        if (batchSeen > 0 && !row.hasExplicitTime) {
          duplicateStatus = "possible_duplicate_review";
          duplicateReason =
            "Repeated same-day payment of identical amount with no reference ID — kept selected because repeated small purchases (e.g., tea/transit) are often legitimate. Uncheck if unintended.";
          includeInImport = row.transactionStatus === "completed";
        } else {
          duplicateStatus = "unique";
        }
      }
    }

    // ==================== EXPLAINABLE ANOMALY & RISK SCORING ====================
    let riskScore = 0;
    const riskFactors: string[] = [];

    if (row.direction === "debit" && row.transactionStatus === "completed") {
      // Factor 1: Unusual late-night time — STRICTLY ONLY when an explicit timestamp exists!
      if (row.hasExplicitTime && row.transactionTime) {
        const mins = parseMinutesSinceMidnight(row.transactionTime);
        if (mins !== null && mins >= 0 && mins <= 299) {
          // 00:00 to 04:59 IST
          riskScore += 38;
          riskFactors.push(
            `Unusual late-night transaction time (${row.transactionTime.slice(0, 5)} IST)`
          );
        }
      }

      // Factor 2: Unusually high transaction amount (excluding rent, loan EMI, self-transfers)
      const isExpectedLargeCategory =
        row.detailedCategory === "rent" ||
        row.detailedCategory === "loan_emi" ||
        row.detailedCategory === "credit_card_repayment" ||
        row.detailedCategory === "bank_transfer" ||
        row.detailedCategory === "savings_transfer" ||
        row.detailedCategory === "investment";

      if (!isExpectedLargeCategory && row.amountPaise >= highValueThresholdPaise) {
        riskScore += 40;
        riskFactors.push(
          `Unusually high debit (₹${(row.amountPaise / 100).toLocaleString("en-IN")}) exceeds personal baseline`
        );
      }

      // Factor 3: New / first-seen merchant or beneficiary with substantial transfer
      if (
        !knownMerchants.has(merchNorm) &&
        !isExpectedLargeCategory &&
        row.amountPaise >= 1_000_000 // ₹10,000+
      ) {
        riskScore += 22;
        riskFactors.push(
          `First-seen merchant or beneficiary ("${row.merchant}") for ₹10,000+ payment`
        );
      }

      // Factor 4: Unexpected international card / foreign currency payment
      if (
        row.paymentMode === "INTERNATIONAL_CARD" ||
        row.currency.toUpperCase() !== "INR"
      ) {
        riskScore += 45;
        riskFactors.push(
          `International / foreign-currency charge (${row.currency})`
        );
      }

      // Factor 5: Rapid consecutive or repeated micro-charges on same date
      const sameDayPeers = batchByDate.get(row.transactionDateIso) ?? [];
      const sameMerchantDayPeers = sameDayPeers.filter(
        (p) =>
          p.direction === "debit" &&
          (p.normalizedMerchant || normalizeMerchantKey(p.merchant)) === merchNorm
      );

      if (
        sameMerchantDayPeers.length >= 3 &&
        row.amountPaise <= 5_000 && // <= ₹50 micro-charges
        row.detailedCategory !== "tea_snacks" &&
        row.detailedCategory !== "transportation"
      ) {
        riskScore += 36;
        riskFactors.push(
          `${sameMerchantDayPeers.length} repeated micro-charges (≤ ₹50) to "${row.merchant}" on ${row.transactionDateIso}`
        );
      } else if (
        row.hasExplicitTime &&
        row.transactionTime &&
        sameMerchantDayPeers.length >= 2
      ) {
        const myMins = parseMinutesSinceMidnight(row.transactionTime);
        if (myMins !== null) {
          const closeBurst = sameMerchantDayPeers.filter((p) => {
            if (p.stagingId === row.stagingId || !p.hasExplicitTime) return false;
            const otherMins = parseMinutesSinceMidnight(p.transactionTime);
            return otherMins !== null && Math.abs(otherMins - myMins) <= 5;
          });
          if (closeBurst.length > 0) {
            riskScore += 35;
            riskFactors.push(
              `Rapid consecutive charge to "${row.merchant}" within 5 minutes`
            );
          }
        }
      }
    }

    riskScore = Math.min(98, riskScore);
    let riskTier: RiskSeverityTier = "low";
    if (riskScore >= 70) {
      riskTier = "high";
    } else if (riskScore >= 35) {
      riskTier = "review_recommended";
    }

    return {
      ...row,
      includeInImport,
      duplicateStatus,
      duplicateReason,
      matchedExistingTransactionId,
      riskScore,
      riskTier,
      riskFactors,
    };
  });
}

export function computeImportReviewMetrics(
  rows: StagedImportTransaction[],
  reconciliationMode: BalanceReconciliationMode
): ImportReviewMetrics {
  let selectedCount = 0;
  let incomeCount = 0;
  let expenseCount = 0;
  let transferOrNeutralCount = 0;
  let confirmedDuplicatesCount = 0;
  let possibleDuplicatesCount = 0;
  let lowConfidenceCount = 0;
  let unusualRiskCount = 0;
  let uncategorizedCount = 0;
  let selectedCreditsPaise: Paise = 0;
  let selectedDebitsPaise: Paise = 0;

  for (const r of rows) {
    if (r.duplicateStatus === "confirmed_duplicate") confirmedDuplicatesCount++;
    if (r.duplicateStatus === "possible_duplicate_review")
      possibleDuplicatesCount++;
    if (r.extractionConfidence < 0.75 || r.categorizationConfidence < 0.6)
      lowConfidenceCount++;
    if (r.riskTier !== "low") unusualRiskCount++;
    if (r.detailedCategory === "other" || r.spendingPurpose === "unknown")
      uncategorizedCount++;

    if (
      r.kind === "internal_transfer" ||
      r.kind === "atm_withdrawal" ||
      r.kind === "credit_card_repayment"
    ) {
      transferOrNeutralCount++;
    } else if (r.direction === "credit") {
      incomeCount++;
    } else {
      expenseCount++;
    }

    if (r.includeInImport && r.transactionStatus === "completed") {
      selectedCount++;
      if (r.direction === "credit") {
        selectedCreditsPaise += r.amountPaise;
      } else {
        selectedDebitsPaise += r.amountPaise;
      }
    }
  }

  const projectedBalanceDeltaPaise =
    reconciliationMode === "historical_already_reflected"
      ? 0
      : selectedCreditsPaise - selectedDebitsPaise;

  return {
    totalDetected: rows.length,
    selectedCount,
    incomeCount,
    expenseCount,
    transferOrNeutralCount,
    confirmedDuplicatesCount,
    possibleDuplicatesCount,
    lowConfidenceCount,
    unusualRiskCount,
    uncategorizedCount,
    selectedCreditsPaise,
    selectedDebitsPaise,
    projectedBalanceDeltaPaise,
  };
}

/**
 * Deterministically commits approved import rows into a FinancialLedgerState:
 * - Generates stable idempotent IDs so repeated imports never duplicate records.
 * - Respects `historical_already_reflected` (zero double-deduction of onboarding balances)
 *   vs `adjust_current_balance` (updates account/card/obligation balances accurately).
 * - Preserves date-only records without inventing timestamps.
 */
export function applyApprovedImportBatchToLedger(params: {
  state: FinancialLedgerState;
  approvedRows: StagedImportTransaction[];
  targetAccountOrCardId: string;
  reconciliationMode: BalanceReconciliationMode;
  fileName: string;
  sourceFormat: "csv" | "xlsx" | "pdf" | "image_receipt";
}): {
  nextState: FinancialLedgerState;
  importedTransactions: Transaction[];
  batchSummary: ImportBatchSummary;
} {
  const {
    state,
    approvedRows,
    targetAccountOrCardId,
    reconciliationMode,
    fileName,
    sourceFormat,
  } = params;

  const nowIso = new Date().toISOString();
  const batchId = `imp-${Date.now()}-${fnv1aHex(fileName + nowIso).slice(0, 6)}`;

  const nextAccounts = state.accounts.map((a) => ({ ...a }));
  const nextCreditCards = state.creditCards.map((c) => ({ ...c }));
  const nextObligations = state.obligations.map((o) => ({ ...o }));
  const existingIds = new Set(state.transactions.map((t) => t.id));

  const targetBankAccount = nextAccounts.find(
    (a) => a.id === targetAccountOrCardId
  );
  const targetCreditCard = nextCreditCards.find(
    (c) => c.id === targetAccountOrCardId
  );
  const cashWallet = nextAccounts.find((a) => a.accountType === "cash_wallet");

  const importedTransactions: Transaction[] = [];
  let skippedDuplicates = 0;
  let netBalanceAdjustmentPaise: Paise = 0;

  // Track occurrence index per identical signature inside this batch so two legitimate ₹20 teas get distinct stable IDs
  const batchSignatureOccurrence = new Map<string, number>();

  for (const row of approvedRows) {
    if (!row.includeInImport) {
      if (row.duplicateStatus === "confirmed_duplicate") {
        skippedDuplicates++;
      }
      continue;
    }

    const baseSig = [
      targetAccountOrCardId,
      row.transactionDateIso,
      row.transactionTime ?? "date_only",
      row.direction,
      row.amountPaise,
      row.transactionReference || row.upiReference || "no_ref",
      row.runningBalancePaise ?? "no_bal",
      row.normalizedMerchant,
    ].join("|");

    const occ = batchSignatureOccurrence.get(baseSig) ?? 0;
    batchSignatureOccurrence.set(baseSig, occ + 1);

    const stableId = `txn-imp-${fnv1aHex(`${baseSig}#${occ}`)}`;
    if (existingIds.has(stableId)) {
      skippedDuplicates++;
      continue;
    }
    existingIds.add(stableId);

    const mapped = mapDetailedCategoryToLedger(
      row.detailedCategory,
      row.spendingPurpose
    );

    // Preserve date-only records cleanly: timestampIso uses YYYY-MM-DD when hasExplicitTime is false
    const timestampIso =
      row.hasExplicitTime && row.transactionTime
        ? `${row.transactionDateIso}T${row.transactionTime}+05:30`
        : row.transactionDateIso;

    const cycleMonth = row.transactionDateIso.slice(0, 7);

    const createdTxn: Transaction = {
      id: stableId,
      timestampIso,
      transactionDateIso: row.transactionDateIso,
      transactionTime: row.hasExplicitTime ? row.transactionTime : undefined,
      hasExplicitTime: row.hasExplicitTime,
      valueDateIso: row.valueDateIso,
      importedAtIso: nowIso,
      cycleMonth,
      merchant: row.merchant,
      normalizedMerchant: row.normalizedMerchant,
      description: row.description,
      amountPaise: row.amountPaise,
      kind: row.kind,
      paymentMode: row.paymentMode,
      category: mapped.category,
      detailedCategory: row.detailedCategory,
      spendingPurpose: row.spendingPurpose,
      classification: mapped.classification,
      sourceAccountId: targetBankAccount ? targetBankAccount.id : undefined,
      destinationAccountId:
        row.destinationAccountId ??
        (row.kind === "atm_withdrawal" && state.config.cashTrackingEnabled
          ? cashWallet?.id
          : undefined),
      creditCardId: targetCreditCard ? targetCreditCard.id : undefined,
      linkedObligationId: row.linkedObligationId,
      runningBalancePaise: row.runningBalancePaise,
      transactionReference: row.transactionReference,
      upiReference: row.upiReference,
      currency: row.currency,
      transactionStatus: row.transactionStatus,
      counterpartyKind: row.counterpartyKind,
      importSource: sourceFormat,
      importBatchId: batchId,
      sourceRowOrPage: row.sourceRowOrPage,
      extractionConfidence: row.extractionConfidence,
      categorizationConfidence: row.categorizationConfidence,
      categorizationSource: row.categorizationSource,
      isHistoricalReconciled:
        reconciliationMode === "historical_already_reflected",
      riskScore: row.riskScore > 0 ? row.riskScore : undefined,
      riskTier: row.riskTier,
      riskFactors: row.riskFactors.length > 0 ? row.riskFactors : undefined,
      riskExplanation:
        row.riskFactors.length > 0 ? row.riskFactors.join(" · ") : undefined,
      riskStatus: row.riskTier !== "low" ? "flagged_review" : "normal",
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    importedTransactions.push(createdTxn);

    // Apply balance & obligation adjustments ONLY in adjust_current_balance mode for completed rows
    if (
      reconciliationMode === "adjust_current_balance" &&
      row.transactionStatus === "completed"
    ) {
      if (targetBankAccount) {
        if (row.direction === "credit") {
          targetBankAccount.balancePaise += row.amountPaise;
          netBalanceAdjustmentPaise += row.amountPaise;
        } else {
          targetBankAccount.balancePaise -= row.amountPaise;
          netBalanceAdjustmentPaise -= row.amountPaise;

          // Internal self-transfer destination credit (prevents combined-balance drift)
          if (row.kind === "internal_transfer" && row.destinationAccountId) {
            const dst = nextAccounts.find(
              (a) => a.id === row.destinationAccountId
            );
            if (dst && dst.id !== targetBankAccount.id) {
              dst.balancePaise += row.amountPaise;
            }
          }

          // ATM withdrawal into Cash Wallet when cash tracking is enabled
          if (
            row.kind === "atm_withdrawal" &&
            cashWallet &&
            state.config.cashTrackingEnabled
          ) {
            cashWallet.balancePaise += row.amountPaise;
          }

          // Reserved obligation settlement (keeps Safe-to-Spend unchanged when paying reserved rent/EMI)
          if (row.linkedObligationId) {
            const ob = nextObligations.find(
              (o) => o.id === row.linkedObligationId
            );
            if (ob) {
              ob.paidPaise += row.amountPaise;
              if (ob.linkedCreditCardId) {
                const cc = nextCreditCards.find(
                  (c) => c.id === ob.linkedCreditCardId
                );
                if (cc) {
                  const settledStmt = Math.min(
                    cc.statementDuePaise,
                    row.amountPaise
                  );
                  cc.statementDuePaise -= settledStmt;
                  const rem = row.amountPaise - settledStmt;
                  if (rem > 0) {
                    cc.unbilledSpendsPaise = Math.max(
                      0,
                      cc.unbilledSpendsPaise - rem
                    );
                  }
                }
              }
            }
          }
        }
      } else if (targetCreditCard) {
        if (row.direction === "debit") {
          targetCreditCard.unbilledSpendsPaise += row.amountPaise;
          netBalanceAdjustmentPaise -= row.amountPaise;
        } else {
          // Refund or credit card bill payment received on card statement
          const settledStmt = Math.min(
            targetCreditCard.statementDuePaise,
            row.amountPaise
          );
          targetCreditCard.statementDuePaise -= settledStmt;
          const rem = row.amountPaise - settledStmt;
          if (rem > 0) {
            targetCreditCard.unbilledSpendsPaise = Math.max(
              0,
              targetCreditCard.unbilledSpendsPaise - rem
            );
          }
          netBalanceAdjustmentPaise += row.amountPaise;
        }
      }
    }
  }

  // Sort combined transactions newest-first by date/timestamp
  const mergedTransactions = [
    ...importedTransactions,
    ...state.transactions,
  ].sort((a, b) => b.timestampIso.localeCompare(a.timestampIso));

  const batchSummary: ImportBatchSummary = {
    id: batchId,
    fileName,
    sourceFormat,
    targetAccountOrCardId,
    reconciliationMode,
    totalDetected: approvedRows.length,
    importedCount: importedTransactions.length,
    skippedDuplicates,
    netBalanceAdjustmentPaise,
    importedAtIso: nowIso,
  };

  return {
    nextState: {
      ...state,
      accounts: nextAccounts,
      creditCards: nextCreditCards,
      obligations: nextObligations,
      transactions: mergedTransactions,
      imports: [batchSummary, ...(state.imports ?? [])],
    },
    importedTransactions,
    batchSummary,
  };
}
