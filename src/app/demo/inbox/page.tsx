"use client";

import React, { useMemo } from "react";
import { createInitialDemoLedgerState } from "@/features/finance/data/synthetic-indian-data";
import { FinancialInboxView } from "@/features/inbox/components/financial-inbox-view";
import { useFinGuardStore } from "@/store/use-finguard-store";

export default function DemoFinancialInboxPage() {
  const storeLedger = useFinGuardStore((s) => s.ledger);
  const hasHydrated = useFinGuardStore((s) => s.hasHydrated);
  const ingestMessage = useFinGuardStore((s) => s.ingestMessage);
  const confirmInboxCredit = useFinGuardStore((s) => s.confirmInboxCredit);
  const dismissInboxItem = useFinGuardStore((s) => s.dismissInboxItem);
  const splitEvidence = useFinGuardStore((s) => s.splitEvidence);
  const addTransaction = useFinGuardStore((s) => s.addTransaction);
  const editTransaction = useFinGuardStore((s) => s.editTransaction);
  const importStatementBatch = useFinGuardStore((s) => s.importStatementBatch);
  const saveMerchantRule = useFinGuardStore((s) => s.saveMerchantRule);
  const deleteMerchantRule = useFinGuardStore((s) => s.deleteMerchantRule);
  const updateSalaryAndBudget = useFinGuardStore(
    (s) => s.updateSalaryAndBudget
  );
  const resetDemoData = useFinGuardStore((s) => s.resetDemoData);

  const fallbackLedger = useMemo(() => createInitialDemoLedgerState(), []);
  const ledger = hasHydrated ? storeLedger : fallbackLedger;

  return (
    <FinancialInboxView
      workspaceMode="demo"
      ledger={ledger}
      onResetDemo={resetDemoData}
      onIngestMessage={ingestMessage}
      onConfirmInboxCredit={confirmInboxCredit}
      onDismissInboxItem={dismissInboxItem}
      onSplitEvidence={splitEvidence}
      onAddTransaction={addTransaction}
      onEditTransaction={editTransaction}
      onImportBatch={importStatementBatch}
      onSaveMerchantRule={saveMerchantRule}
      onDeleteMerchantRule={deleteMerchantRule}
      onUpdateSalaryAndBudget={updateSalaryAndBudget}
    />
  );
}
