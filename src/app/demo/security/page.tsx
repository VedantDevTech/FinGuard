"use client";

import React, { useMemo } from "react";
import { createInitialDemoLedgerState } from "@/features/finance/data/synthetic-indian-data";
import { FinGuardShieldView } from "@/features/security/components/finguard-shield-view";
import { useFinGuardStore } from "@/store/use-finguard-store";

export default function DemoFinGuardShieldPage() {
  const storeLedger = useFinGuardStore((s) => s.ledger);
  const hasHydrated = useFinGuardStore((s) => s.hasHydrated);
  const addTransaction = useFinGuardStore((s) => s.addTransaction);
  const updateSalaryAndBudget = useFinGuardStore(
    (s) => s.updateSalaryAndBudget
  );
  const reviewFlaggedTransaction = useFinGuardStore(
    (s) => s.reviewFlaggedTransaction
  );
  const resolveSecurityAlert = useFinGuardStore((s) => s.resolveSecurityAlert);
  const saveSecurityPreferences = useFinGuardStore(
    (s) => s.saveSecurityPreferences
  );
  const resetDemoData = useFinGuardStore((s) => s.resetDemoData);

  const fallbackLedger = useMemo(() => createInitialDemoLedgerState(), []);
  const ledger = hasHydrated ? storeLedger : fallbackLedger;

  return (
    <FinGuardShieldView
      workspaceMode="demo"
      ledger={ledger}
      onResetDemo={resetDemoData}
      onAddTransaction={addTransaction}
      onUpdateSalaryAndBudget={updateSalaryAndBudget}
      onReviewTransactionRisk={reviewFlaggedTransaction}
      onResolveSecurityAlert={resolveSecurityAlert}
      onSaveSecurityPreferences={saveSecurityPreferences}
    />
  );
}
