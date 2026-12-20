import {
  mapDetailedCategoryToLedger,
  OBLIGATION_TO_SPENDING_CATEGORY,
} from "../constants";
import { rupeesToPaise, type Paise } from "../currency";
import type {
  AddTransactionInput,
  SalaryBudgetUpdateInput,
} from "../schemas";
import type {
  DetailedTransactionCategory,
  FinancialLedgerState,
  MerchantMemoryRule,
  PaymentMode,
  RiskReviewStatus,
  SpendingCategory,
  SpendingPurpose,
  Transaction,
} from "../types";

function createTransactionId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `txn-${Date.now()}-${rand}`;
}

function evaluateTransactionRisk(input: AddTransactionInput): {
  riskScore?: number;
  riskExplanation?: string;
  riskStatus: RiskReviewStatus;
} {
  if (input.paymentMode === "INTERNATIONAL_CARD") {
    return {
      riskScore: 76,
      riskExplanation:
        "Unexpected international card charge detected outside usual domestic merchant profile. Please verify if authorized.",
      riskStatus: "flagged_review",
    };
  }
  if (
    input.entryType === "discretionary_expense" &&
    input.amountRupees >= 25_000
  ) {
    return {
      riskScore: 64,
      riskExplanation:
        "High-value discretionary debit exceeds typical single-transaction baseline (₹1,500–₹8,500).",
      riskStatus: "flagged_review",
    };
  }
  return { riskStatus: "normal" };
}

/**
 * Pure deterministic ledger transition for recording a new transaction.
 */
export function applyAddTransaction(
  state: FinancialLedgerState,
  input: AddTransactionInput
): FinancialLedgerState {
  const amountPaise = rupeesToPaise(input.amountRupees);
  const timestampIso =
    input.timestampIso ?? `${state.config.referenceDateIso}T14:30:00+05:30`;
  const cycleMonth = timestampIso.slice(0, 7);

  const defaultSourceId =
    input.sourceAccountId ?? state.config.primarySalaryAccountId;

  const nextAccounts = state.accounts.map((acc) => ({ ...acc }));
  const nextCreditCards = state.creditCards.map((cc) => ({ ...cc }));
  const nextObligations = state.obligations.map((ob) => ({ ...ob }));

  const risk = evaluateTransactionRisk(input);
  let createdTxn: Transaction;

  if (input.entryType === "internal_transfer") {
    const src = nextAccounts.find((a) => a.id === input.sourceAccountId);
    const dst = nextAccounts.find((a) => a.id === input.destinationAccountId);
    if (!src || !dst || src.id === dst.id) {
      throw new Error("Valid distinct source and destination accounts required");
    }

    src.balancePaise -= amountPaise;
    dst.balancePaise += amountPaise;

    createdTxn = {
      id: createTransactionId(),
      timestampIso,
      cycleMonth,
      merchant: input.merchant || `${src.shortCode} → ${dst.shortCode} Transfer`,
      description:
        input.description ||
        `Internal transfer from ${src.institutionName} to ${dst.institutionName}`,
      amountPaise,
      kind: "internal_transfer",
      paymentMode: "INTERNAL_TRANSFER",
      category: "internal_transfer",
      classification: "savings_transfer",
      sourceAccountId: src.id,
      destinationAccountId: dst.id,
      riskStatus: "normal",
    };
  } else if (input.entryType === "atm_withdrawal") {
    const src = nextAccounts.find((a) => a.id === defaultSourceId);
    if (!src) {
      throw new Error("Source bank account not found");
    }
    src.balancePaise -= amountPaise;

    const cashWallet = nextAccounts.find((a) => a.accountType === "cash_wallet");
    if (cashWallet && state.config.cashTrackingEnabled) {
      cashWallet.balancePaise += amountPaise;
    }

    createdTxn = {
      id: createTransactionId(),
      timestampIso,
      cycleMonth,
      merchant: input.merchant || "ATM Cash Withdrawal",
      description:
        input.description ||
        (state.config.cashTrackingEnabled
          ? "Transferred to Cash Wallet (no double expense counting)"
          : "Direct ATM cash withdrawal"),
      amountPaise,
      kind: "atm_withdrawal",
      paymentMode: "ATM_WITHDRAWAL",
      category: "cash_withdrawal",
      classification: "savings_transfer",
      sourceAccountId: src.id,
      destinationAccountId: cashWallet?.id,
      riskStatus: "normal",
    };
  } else if (input.entryType === "pay_obligation") {
    const obligation = nextObligations.find(
      (o) => o.id === input.linkedObligationId
    );
    if (!obligation) {
      throw new Error("Selected obligation not found");
    }
    const src = nextAccounts.find((a) => a.id === defaultSourceId);
    if (!src) {
      throw new Error("Source bank account not found");
    }

    src.balancePaise -= amountPaise;
    obligation.paidPaise += amountPaise;

    // If paying a credit card statement obligation, settle the card balance without double-counting spend
    if (obligation.linkedCreditCardId) {
      const card = nextCreditCards.find(
        (c) => c.id === obligation.linkedCreditCardId
      );
      if (card) {
        const appliedToStatement = Math.min(card.statementDuePaise, amountPaise);
        card.statementDuePaise -= appliedToStatement;
        const remainder = amountPaise - appliedToStatement;
        if (remainder > 0) {
          card.unbilledSpendsPaise = Math.max(
            0,
            card.unbilledSpendsPaise - remainder
          );
        }
      }

      createdTxn = {
        id: createTransactionId(),
        timestampIso,
        cycleMonth,
        merchant: input.merchant || obligation.payeeLabel,
        description:
          input.description || `Settled reserved bill: ${obligation.title}`,
        amountPaise,
        kind: "credit_card_repayment",
        paymentMode: input.paymentMode,
        category: "credit_card_bill",
        classification: "liability_settlement",
        sourceAccountId: src.id,
        creditCardId: obligation.linkedCreditCardId,
        linkedObligationId: obligation.id,
        riskStatus: "normal",
      };
    } else {
      createdTxn = {
        id: createTransactionId(),
        timestampIso,
        cycleMonth,
        merchant: input.merchant || obligation.payeeLabel,
        description:
          input.description || `Paid reserved obligation: ${obligation.title}`,
        amountPaise,
        kind: "obligation_payment",
        paymentMode: input.paymentMode,
        category: OBLIGATION_TO_SPENDING_CATEGORY[obligation.category],
        classification: "essential_need",
        sourceAccountId: src.id,
        linkedObligationId: obligation.id,
        riskStatus: "normal",
      };
    }
  } else if (input.entryType === "income_or_refund") {
    const dst = nextAccounts.find((a) => a.id === defaultSourceId);
    if (!dst) {
      throw new Error("Destination account not found");
    }
    dst.balancePaise += amountPaise;

    const isSalary = input.category === "salary";
    createdTxn = {
      id: createTransactionId(),
      timestampIso,
      cycleMonth,
      merchant: input.merchant,
      description:
        input.description || (isSalary ? "Salary inflow" : "Merchant refund / credit"),
      amountPaise,
      kind: isSalary ? "income" : "refund",
      paymentMode: input.paymentMode,
      category: isSalary ? "salary" : "refund",
      classification: "income_inflow",
      sourceAccountId: dst.id,
      riskStatus: "normal",
    };
  } else {
    // discretionary_expense
    if (input.paymentMode === "CREDIT_CARD") {
      const cardId = input.creditCardId ?? nextCreditCards[0]?.id;
      const card = nextCreditCards.find((c) => c.id === cardId);
      if (!card) {
        throw new Error("Credit card not found");
      }
      card.unbilledSpendsPaise += amountPaise;

      createdTxn = {
        id: createTransactionId(),
        timestampIso,
        cycleMonth,
        merchant: input.merchant,
        description:
          input.description || `Unbilled credit card spend on ${card.cardName}`,
        amountPaise,
        kind: "expense",
        paymentMode: "CREDIT_CARD",
        category: input.category,
        classification: "discretionary_want",
        creditCardId: card.id,
        riskScore: risk.riskScore,
        riskExplanation: risk.riskExplanation,
        riskStatus: risk.riskStatus,
      };
    } else {
      const srcId =
        input.paymentMode === "CASH"
          ? nextAccounts.find((a) => a.accountType === "cash_wallet")?.id ??
            defaultSourceId
          : defaultSourceId;
      const src = nextAccounts.find((a) => a.id === srcId);
      if (!src) {
        throw new Error("Source account not found");
      }
      src.balancePaise -= amountPaise;

      createdTxn = {
        id: createTransactionId(),
        timestampIso,
        cycleMonth,
        merchant: input.merchant,
        description: input.description || "Discretionary spend",
        amountPaise,
        kind: "expense",
        paymentMode: input.paymentMode,
        category: input.category,
        classification: "discretionary_want",
        sourceAccountId: src.id,
        riskScore: risk.riskScore,
        riskExplanation: risk.riskExplanation,
        riskStatus: risk.riskStatus,
      };
    }
  }

  return {
    ...state,
    accounts: nextAccounts,
    creditCards: nextCreditCards,
    obligations: nextObligations,
    transactions: [createdTxn, ...state.transactions],
  };
}

/**
 * Convenience action to settle the remaining unpaid amount of an obligation in one click.
 */
export function applyPayObligationRemaining(
  state: FinancialLedgerState,
  obligationId: string,
  sourceAccountId?: string
): FinancialLedgerState {
  const ob = state.obligations.find((o) => o.id === obligationId);
  if (!ob) return state;

  const remainingPaise = Math.max(0, ob.allocatedPaise - ob.paidPaise);
  if (remainingPaise <= 0) return state;

  return applyAddTransaction(state, {
    entryType: "pay_obligation",
    amountRupees: remainingPaise / 100,
    merchant: ob.payeeLabel,
    description: `Settled ${ob.title}`,
    paymentMode: ob.category === "loan_emi" ? "NACH_EMI" : "UPI",
    category: OBLIGATION_TO_SPENDING_CATEGORY[ob.category],
    sourceAccountId: sourceAccountId ?? state.config.primarySalaryAccountId,
    linkedObligationId: ob.id,
  });
}

/**
 * Pure deterministic update for salary configuration, protected savings, savings goal, and obligation budgets.
 */
export function applySalaryAndBudgetUpdate(
  state: FinancialLedgerState,
  update: SalaryBudgetUpdateInput
): FinancialLedgerState {
  const updatedMap = new Map(update.obligations.map((o) => [o.id, o]));
  const nextCreditCards = state.creditCards.map((cc) => ({ ...cc }));

  const nextObligations = state.obligations.map((ob) => {
    const edited = updatedMap.get(ob.id);
    if (!edited) return ob;

    const nextAllocatedPaise = rupeesToPaise(edited.allocatedRupees);
    const nextPaidPaise = rupeesToPaise(edited.paidRupees);

    // Keep linked credit card statement due synchronized with manual budget editor changes
    if (ob.linkedCreditCardId) {
      const linkedCard = nextCreditCards.find(
        (cc) => cc.id === ob.linkedCreditCardId
      );
      if (linkedCard) {
        linkedCard.statementDuePaise = Math.max(
          0,
          nextAllocatedPaise - nextPaidPaise
        );
      }
    }

    return {
      ...ob,
      title: edited.title,
      allocatedPaise: nextAllocatedPaise,
      paidPaise: nextPaidPaise,
      dueDateIso: edited.dueDateIso,
    };
  });

  return {
    ...state,
    config: {
      ...state.config,
      monthlyNetSalaryPaise: rupeesToPaise(update.monthlyNetSalaryRupees),
      salaryCreditDay: update.salaryCreditDay,
      nextSalaryDateIso: update.nextSalaryDateIso,
      protectedSavingsPaise: rupeesToPaise(update.protectedSavingsRupees),
      monthlySavingsGoalPaise: rupeesToPaise(update.monthlySavingsGoalRupees),
      cashTrackingEnabled: update.cashTrackingEnabled,
    },
    creditCards: nextCreditCards,
    obligations: nextObligations,
  };
}

/**
 * Updates user review status on a flagged transaction.
 */
export function applyTransactionRiskDecision(
  state: FinancialLedgerState,
  transactionId: string,
  decision: "confirmed_safe" | "marked_suspicious" | "dismissed"
): FinancialLedgerState {
  const nowIso = new Date().toISOString();
  return {
    ...state,
    transactions: state.transactions.map((txn) =>
      txn.id === transactionId
        ? { ...txn, riskStatus: decision, updatedAtIso: nowIso }
        : txn
    ),
  };
}

export interface EditTransactionPatch {
  merchant?: string;
  description?: string;
  transactionDateIso?: string;
  amountPaise?: Paise;
  paymentMode?: PaymentMode;
  detailedCategory?: DetailedTransactionCategory;
  spendingPurpose?: SpendingPurpose;
  category?: SpendingCategory;
}

/**
 * Pure deterministic update for editing an existing transaction.
 * Adjusts account/card balance delta only if the transaction had affected current balances
 * (`!isHistoricalReconciled` and `transactionStatus !== "failed" | "pending" | "reversed"`).
 */
export function applyEditTransaction(
  state: FinancialLedgerState,
  transactionId: string,
  patch: EditTransactionPatch
): FinancialLedgerState {
  const target = state.transactions.find((t) => t.id === transactionId);
  if (!target) return state;

  const nowIso = new Date().toISOString();
  const nextAccounts = state.accounts.map((a) => ({ ...a }));
  const nextCreditCards = state.creditCards.map((c) => ({ ...c }));
  const nextObligations = state.obligations.map((o) => ({ ...o }));

  const nextAmountPaise =
    patch.amountPaise !== undefined ? patch.amountPaise : target.amountPaise;
  const amountDiff = nextAmountPaise - target.amountPaise;

  const affectsLiveBalances =
    !target.isHistoricalReconciled &&
    (target.transactionStatus === undefined ||
      target.transactionStatus === "completed");

  if (affectsLiveBalances && amountDiff !== 0) {
    const isInflow = target.kind === "income" || target.kind === "refund";
    if (target.sourceAccountId) {
      const src = nextAccounts.find((a) => a.id === target.sourceAccountId);
      if (src) {
        src.balancePaise += isInflow ? amountDiff : -amountDiff;
      }
    }
    if (target.kind === "internal_transfer" && target.destinationAccountId) {
      const dst = nextAccounts.find(
        (a) => a.id === target.destinationAccountId
      );
      if (dst) {
        dst.balancePaise += amountDiff;
      }
    }
    if (target.creditCardId && target.kind === "expense") {
      const cc = nextCreditCards.find((c) => c.id === target.creditCardId);
      if (cc) {
        cc.unbilledSpendsPaise = Math.max(0, cc.unbilledSpendsPaise + amountDiff);
      }
    }
    if (target.linkedObligationId) {
      const ob = nextObligations.find((o) => o.id === target.linkedObligationId);
      if (ob) {
        ob.paidPaise = Math.max(0, ob.paidPaise + amountDiff);
      }
    }
  }

  const nextDetailed = patch.detailedCategory ?? target.detailedCategory;
  const nextPurpose = patch.spendingPurpose ?? target.spendingPurpose;
  const mapped = nextDetailed
    ? mapDetailedCategoryToLedger(nextDetailed, nextPurpose)
    : null;

  const nextDateIso =
    patch.transactionDateIso ??
    target.transactionDateIso ??
    target.timestampIso.slice(0, 10);

  const nextTimestampIso =
    target.hasExplicitTime && target.transactionTime
      ? `${nextDateIso}T${target.transactionTime}+05:30`
      : patch.transactionDateIso
        ? nextDateIso
        : target.timestampIso;

  const updatedTxn: Transaction = {
    ...target,
    merchant: patch.merchant?.trim() || target.merchant,
    description:
      patch.description !== undefined ? patch.description : target.description,
    transactionDateIso: nextDateIso,
    timestampIso: nextTimestampIso,
    cycleMonth: nextDateIso.slice(0, 7),
    amountPaise: nextAmountPaise,
    paymentMode: patch.paymentMode ?? target.paymentMode,
    detailedCategory: nextDetailed,
    spendingPurpose: nextPurpose ?? mapped?.defaultPurpose,
    category: patch.category ?? mapped?.category ?? target.category,
    classification: mapped?.classification ?? target.classification,
    categorizationSource:
      patch.detailedCategory || patch.category
        ? "user_confirmed"
        : target.categorizationSource,
    categorizationConfidence:
      patch.detailedCategory || patch.category
        ? 1
        : target.categorizationConfidence,
    updatedAtIso: nowIso,
  };

  return {
    ...state,
    accounts: nextAccounts,
    creditCards: nextCreditCards,
    obligations: nextObligations,
    transactions: state.transactions.map((t) =>
      t.id === transactionId ? updatedTxn : t
    ),
  };
}

/**
 * Pure deterministic deletion of a transaction, reversing live balance effects
 * ONLY when `!isHistoricalReconciled`.
 */
export function applyDeleteTransaction(
  state: FinancialLedgerState,
  transactionId: string
): FinancialLedgerState {
  const target = state.transactions.find((t) => t.id === transactionId);
  if (!target) return state;

  const nextAccounts = state.accounts.map((a) => ({ ...a }));
  const nextCreditCards = state.creditCards.map((c) => ({ ...c }));
  const nextObligations = state.obligations.map((o) => ({ ...o }));

  const affectsLiveBalances =
    !target.isHistoricalReconciled &&
    (target.transactionStatus === undefined ||
      target.transactionStatus === "completed");

  if (affectsLiveBalances) {
    const isInflow = target.kind === "income" || target.kind === "refund";
    if (target.sourceAccountId) {
      const src = nextAccounts.find((a) => a.id === target.sourceAccountId);
      if (src) {
        src.balancePaise += isInflow ? -target.amountPaise : target.amountPaise;
      }
    }
    if (target.kind === "internal_transfer" && target.destinationAccountId) {
      const dst = nextAccounts.find(
        (a) => a.id === target.destinationAccountId
      );
      if (dst) {
        dst.balancePaise -= target.amountPaise;
      }
    }
    if (target.creditCardId && target.kind === "expense") {
      const cc = nextCreditCards.find((c) => c.id === target.creditCardId);
      if (cc) {
        cc.unbilledSpendsPaise = Math.max(
          0,
          cc.unbilledSpendsPaise - target.amountPaise
        );
      }
    }
    if (target.linkedObligationId) {
      const ob = nextObligations.find((o) => o.id === target.linkedObligationId);
      if (ob) {
        ob.paidPaise = Math.max(0, ob.paidPaise - target.amountPaise);
      }
    }
  }

  return {
    ...state,
    accounts: nextAccounts,
    creditCards: nextCreditCards,
    obligations: nextObligations,
    transactions: state.transactions.filter((t) => t.id !== transactionId),
  };
}

/**
 * Upserts a personalized MerchantMemoryRule and optionally applies it retroactively
 * to matching transactions in the user's ledger.
 */
export function applySaveMerchantMemoryRule(
  state: FinancialLedgerState,
  rule: MerchantMemoryRule,
  applyToExistingMatches = true
): FinancialLedgerState {
  const existingRules = state.merchantRules ?? [];
  const nextRules = existingRules.some(
    (r) =>
      r.id === rule.id ||
      r.merchantPattern.toLowerCase() === rule.merchantPattern.toLowerCase()
  )
    ? existingRules.map((r) =>
        r.id === rule.id ||
        r.merchantPattern.toLowerCase() === rule.merchantPattern.toLowerCase()
          ? { ...rule, id: r.id }
          : r
      )
    : [rule, ...existingRules];

  if (!applyToExistingMatches || !rule.enabled) {
    return {
      ...state,
      merchantRules: nextRules,
    };
  }

  const patternLower = rule.merchantPattern.toLowerCase().trim();
  const mapped = mapDetailedCategoryToLedger(
    rule.detailedCategory,
    rule.spendingPurpose
  );
  const nowIso = new Date().toISOString();

  const nextTransactions = state.transactions.map((txn) => {
    const hay = `${txn.normalizedMerchant ?? ""} ${txn.merchant} ${txn.description}`.toLowerCase();
    if (!patternLower || !hay.includes(patternLower)) return txn;
    if (txn.kind !== "expense") return txn;

    return {
      ...txn,
      detailedCategory: rule.detailedCategory,
      spendingPurpose: rule.spendingPurpose,
      category: mapped.category,
      classification: mapped.classification,
      categorizationSource: "merchant_rule" as const,
      categorizationConfidence: 0.99,
      updatedAtIso: nowIso,
    };
  });

  return {
    ...state,
    merchantRules: nextRules,
    transactions: nextTransactions,
  };
}
