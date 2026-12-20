"use client";

import React, { useMemo } from "react";
import { createInitialDemoLedgerState } from "@/features/finance/data/synthetic-indian-data";
import { TransactionsWorkspaceView } from "@/features/transactions/components/transactions-workspace-view";
import { useFinGuardStore } from "@/store/use-finguard-store";

export default function DemoTransactionsPage() {
  const storeLedger = useFinGuardStore((s) => s.ledger);
  const hasHydrated = useFinGuardStore((s) => s.hasHydrated);
  const addTransaction = useFinGuardStore((s) => s.addTransaction);
  const editTransaction = useFinGuardStore((s) => s.editTransaction);
  const deleteTransaction = useFinGuardStore((s) => s.deleteTransaction);
  const importStatementBatch = useFinGuardStore((s) => s.importStatementBatch);
  const saveMerchantRule = useFinGuardStore((s) => s.saveMerchantRule);
  const deleteMerchantRule = useFinGuardStore((s) => s.deleteMerchantRule);
  const reviewFlaggedTransaction = useFinGuardStore(
    (s) => s.reviewFlaggedTransaction
  );
  const promoteRecurringToObligation = useFinGuardStore(
    (s) => s.promoteRecurringToObligation
  );
  const updateSalaryAndBudget = useFinGuardStore(
    (s) => s.updateSalaryAndBudget
  );
  const resetDemoData = useFinGuardStore((s) => s.resetDemoData);

  const fallbackLedger = useMemo(() => createInitialDemoLedgerState(), []);
  const ledger = hasHydrated ? storeLedger : fallbackLedger;

  return (
    <TransactionsWorkspaceView
      workspaceMode="demo"
      ledger={ledger}
      onResetDemo={resetDemoData}
      onAddTransaction={addTransaction}
      onEditTransaction={editTransaction}
      onDeleteTransaction={deleteTransaction}
      onImportBatch={importStatementBatch}
      onSaveMerchantRule={saveMerchantRule}
      onDeleteMerchantRule={deleteMerchantRule}
      onReviewRisk={reviewFlaggedTransaction}
      onPromoteRecurringToObligation={promoteRecurringToObligation}
      onUpdateSalaryAndBudget={updateSalaryAndBudget}
    />
  );
}
