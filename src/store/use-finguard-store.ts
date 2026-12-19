"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { createInitialDemoLedgerState } from "@/features/finance/data/synthetic-indian-data";
import {
  applyAddTransaction,
  applyPayObligationRemaining,
  applySalaryAndBudgetUpdate,
  applyTransactionRiskDecision,
} from "@/features/finance/engine/ledger-mutations";
import type {
  AddTransactionInput,
  SalaryBudgetUpdateInput,
} from "@/features/finance/schemas";
import type { FinancialLedgerState } from "@/features/finance/types";

interface FinGuardStoreState {
  ledger: FinancialLedgerState;
  hasHydrated: boolean;
  setHasHydrated: (hydrated: boolean) => void;
  addTransaction: (input: AddTransactionInput) => void;
  payObligationRemaining: (obligationId: string, sourceAccountId?: string) => void;
  updateSalaryAndBudget: (update: SalaryBudgetUpdateInput) => void;
  reviewFlaggedTransaction: (
    transactionId: string,
    decision: "confirmed_safe" | "marked_suspicious"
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
