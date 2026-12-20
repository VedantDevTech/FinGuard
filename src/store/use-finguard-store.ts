"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type {
  FinancialConnectionId,
  NormalizedAaAccountPayload,
} from "@/features/connections/types";
import { createInitialDemoLedgerState } from "@/features/finance/data/synthetic-indian-data";
import {
  applyAddTransaction,
  applyDeleteTransaction,
  applyEditTransaction,
  applyPayObligationRemaining,
  applySalaryAndBudgetUpdate,
  applySaveMerchantMemoryRule,
  applyTransactionRiskDecision,
  type EditTransactionPatch,
} from "@/features/finance/engine/ledger-mutations";
import type {
  AddTransactionInput,
  SalaryBudgetUpdateInput,
} from "@/features/finance/schemas";
import type {
  EssentialObligation,
  FinancialLedgerState,
  MerchantMemoryRule,
  RecurringPaymentCandidate,
} from "@/features/finance/types";
import {
  confirmPendingInboxCredit,
  deleteImportedDataBySourceInLedger,
  ingestAccountAggregatorPayloadToLedger,
  ingestFinancialMessageToLedger,
  splitSupportingEvidenceToNewTransaction,
  updateConnectionStatusInLedger,
} from "@/features/inbox/engine/multi-source-reconciler";
import type {
  InboxSourceKind,
  SecurityPreferences,
} from "@/features/inbox/types";
import { applyApprovedImportBatchToLedger } from "@/features/transactions/engine/reconciliation-and-risk";
import type {
  BalanceReconciliationMode,
  StagedImportTransaction,
} from "@/features/transactions/types";

interface FinGuardStoreState {
  ledger: FinancialLedgerState;
  hasHydrated: boolean;
  setHasHydrated: (hydrated: boolean) => void;
  addTransaction: (input: AddTransactionInput) => void;
  editTransaction: (transactionId: string, patch: EditTransactionPatch) => void;
  deleteTransaction: (transactionId: string) => void;
  importStatementBatch: (params: {
    approvedRows: StagedImportTransaction[];
    targetAccountOrCardId: string;
    reconciliationMode: BalanceReconciliationMode;
    fileName: string;
    sourceFormat: "csv" | "xlsx" | "pdf" | "image_receipt";
  }) => void;
  ingestMessage: (params: {
    rawText: string;
    sourceHint?: InboxSourceKind;
    targetAccountId?: string;
  }) => void;
  confirmInboxCredit: (
    inboxItemId: string,
    alreadyIncludedInOnboardingBalance?: boolean
  ) => void;
  dismissInboxItem: (inboxItemId: string) => void;
  splitEvidence: (evidenceId: string) => void;
  ingestAaPayload: (
    accounts: NormalizedAaAccountPayload[],
    isAuthoritativeBankFeed?: boolean
  ) => void;
  updateConnectionStatus: (
    connectionId: FinancialConnectionId,
    patch: Parameters<typeof updateConnectionStatusInLedger>[2]
  ) => void;
  deleteImportedDataBySource: (sourceKind: InboxSourceKind) => void;
  saveSecurityPreferences: (prefs: SecurityPreferences) => void;
  resolveSecurityAlert: (
    alertId: string,
    status: "recognized_safe" | "marked_suspicious" | "dismissed"
  ) => void;
  saveMerchantRule: (
    rule: MerchantMemoryRule,
    applyToExisting?: boolean
  ) => void;
  deleteMerchantRule: (ruleId: string) => void;
  promoteRecurringToObligation: (candidate: RecurringPaymentCandidate) => void;
  payObligationRemaining: (
    obligationId: string,
    sourceAccountId?: string
  ) => void;
  updateSalaryAndBudget: (update: SalaryBudgetUpdateInput) => void;
  reviewFlaggedTransaction: (
    transactionId: string,
    decision: "confirmed_safe" | "marked_suspicious" | "dismissed"
  ) => void;
  resetDemoData: () => void;
}

export const FINGUARD_STORAGE_KEY = "finguard-ai-demo-ledger-v1";

export const useFinGuardStore = create<FinGuardStoreState>()(
  persist(
    (set) => ({
      ledger: createInitialDemoLedgerState(),
      hasHydrated: false,
      setHasHydrated: (hydrated) => set({ hasHydrated: hydrated }),

      addTransaction: (input) =>
        set((state) => ({
          ledger: applyAddTransaction(state.ledger, input),
        })),

      editTransaction: (transactionId, patch) =>
        set((state) => ({
          ledger: applyEditTransaction(state.ledger, transactionId, patch),
        })),

      deleteTransaction: (transactionId) =>
        set((state) => ({
          ledger: applyDeleteTransaction(state.ledger, transactionId),
        })),

      importStatementBatch: (params) =>
        set((state) => {
          const { nextState } = applyApprovedImportBatchToLedger({
            state: state.ledger,
            ...params,
          });
          return { ledger: nextState };
        }),

      ingestMessage: (params) =>
        set((state) => {
          const { nextState } = ingestFinancialMessageToLedger({
            state: state.ledger,
            ...params,
          });
          return { ledger: nextState };
        }),

      confirmInboxCredit: (inboxItemId, alreadyIncludedInOnboardingBalance) =>
        set((state) => ({
          ledger: confirmPendingInboxCredit(state.ledger, inboxItemId, {
            alreadyIncludedInOnboardingBalance,
          }),
        })),

      dismissInboxItem: (inboxItemId) =>
        set((state) => ({
          ledger: {
            ...state.ledger,
            inboxItems: (state.ledger.inboxItems ?? []).map((i) =>
              i.id === inboxItemId
                ? { ...i, resolutionStatus: "dismissed" as const }
                : i
            ),
          },
        })),

      splitEvidence: (evidenceId) =>
        set((state) => ({
          ledger: splitSupportingEvidenceToNewTransaction(
            state.ledger,
            evidenceId
          ),
        })),

      ingestAaPayload: (accounts, isAuthoritativeBankFeed = false) =>
        set((state) => {
          const { nextState } = ingestAccountAggregatorPayloadToLedger({
            state: state.ledger,
            accounts,
            isAuthoritativeBankFeed,
          });
          return { ledger: nextState };
        }),

      updateConnectionStatus: (connectionId, patch) =>
        set((state) => ({
          ledger: updateConnectionStatusInLedger(
            state.ledger,
            connectionId,
            patch
          ),
        })),

      deleteImportedDataBySource: (sourceKind) =>
        set((state) => ({
          ledger: deleteImportedDataBySourceInLedger(state.ledger, sourceKind),
        })),

      saveSecurityPreferences: (prefs) =>
        set((state) => ({
          ledger: {
            ...state.ledger,
            securityPreferences: {
              ...prefs,
              updatedAtIso: new Date().toISOString(),
            },
          },
        })),

      resolveSecurityAlert: (alertId, status) =>
        set((state) => ({
          ledger: {
            ...state.ledger,
            securityAlerts: (state.ledger.securityAlerts ?? []).map((a) =>
              a.id === alertId ? { ...a, status } : a
            ),
          },
        })),

      saveMerchantRule: (rule, applyToExisting = true) =>
        set((state) => ({
          ledger: applySaveMerchantMemoryRule(
            state.ledger,
            rule,
            applyToExisting
          ),
        })),

      deleteMerchantRule: (ruleId) =>
        set((state) => ({
          ledger: {
            ...state.ledger,
            merchantRules: (state.ledger.merchantRules ?? []).filter(
              (r) => r.id !== ruleId
            ),
          },
        })),

      promoteRecurringToObligation: (candidate) =>
        set((state) => {
          if (candidate.alreadyLinkedObligationId) return state;
          const nowIso = new Date().toISOString();
          const newOb: EssentialObligation = {
            id: `ob-demo-rec-${Date.now()}`,
            title: `${candidate.merchantDisplay} (Recurring)`,
            category:
              candidate.detailedCategory === "rent"
                ? "rent"
                : candidate.detailedCategory === "electricity"
                  ? "electricity"
                  : candidate.detailedCategory === "loan_emi"
                    ? "loan_emi"
                    : candidate.detailedCategory === "subscriptions"
                      ? "subscriptions"
                      : "other_essential",
            allocatedPaise: candidate.averageAmountPaise,
            paidPaise: 0,
            dueDateIso: candidate.estimatedNextDateIso,
            isRecurringMonthly: candidate.cadence === "monthly",
            payeeLabel: candidate.merchantDisplay,
            createdAtIso: nowIso,
            updatedAtIso: nowIso,
          };
          return {
            ledger: {
              ...state.ledger,
              obligations: [...state.ledger.obligations, newOb],
            },
          };
        }),

      payObligationRemaining: (obligationId, sourceAccountId) =>
        set((state) => ({
          ledger: applyPayObligationRemaining(
            state.ledger,
            obligationId,
            sourceAccountId
          ),
        })),

      updateSalaryAndBudget: (update) =>
        set((state) => ({
          ledger: applySalaryAndBudgetUpdate(state.ledger, update),
        })),

      reviewFlaggedTransaction: (transactionId, decision) =>
        set((state) => ({
          ledger: applyTransactionRiskDecision(
            state.ledger,
            transactionId,
            decision
          ),
        })),

      resetDemoData: () =>
        set({
          ledger: createInitialDemoLedgerState(),
        }),
    }),
    {
      name: FINGUARD_STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ ledger: state.ledger }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    }
  )
);
