import { OBLIGATION_TO_SPENDING_CATEGORY } from "../constants";
import { rupeesToPaise } from "../currency";
import type {
  AddTransactionInput,
  SalaryBudgetUpdateInput,
} from "../schemas";
import type {
  FinancialLedgerState,
  RiskReviewStatus,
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
  decision: "confirmed_safe" | "marked_suspicious"
): FinancialLedgerState {
  return {
    ...state,
    transactions: state.transactions.map((txn) =>
      txn.id === transactionId ? { ...txn, riskStatus: decision } : txn
    ),
  };
}
