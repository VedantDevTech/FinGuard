"use client";

import React from "react";
import { FinancialConnectionsView } from "@/features/connections/components/financial-connections-view";
import { useFinGuardStore } from "@/store/use-finguard-store";

export default function DemoConnectionsPage() {
  const {
    ledger,
    addTransaction,
    updateSalaryAndBudget,
    ingestAaPayload,
    ingestMessage,
    updateConnectionStatus,
    deleteImportedDataBySource,
    resetDemoData,
  } = useFinGuardStore();

  return (
    <FinancialConnectionsView
      workspaceMode="demo"
      ledger={ledger}
      onResetDemo={resetDemoData}
      onAddTransaction={addTransaction}
      onUpdateSalaryAndBudget={updateSalaryAndBudget}
      onIngestAaPayload={ingestAaPayload}
      onIngestMessageText={(rawText, sourceHint) =>
        ingestMessage({ rawText, sourceHint })
      }
      onUpdateConnection={updateConnectionStatus}
      onDeleteImportedBySource={deleteImportedDataBySource}
    />
  );
}
