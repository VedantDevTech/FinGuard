"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-context";
import type { FinancialLedgerState } from "@/features/finance/types";
import {
  commitApprovedImportBatchToFirestore,
  deleteUserMerchantRuleFromFirestore,
  deleteUserTransactionFromFirestore,
  editUserTransactionInFirestore,
  loadUserFinancialWorkspace,
  promoteRecurringCandidateToObligationInFirestore,
  recordUserTransactionInFirestore,
  saveUserMerchantRuleInFirestore,
  updateUserRiskDecisionInFirestore,
  updateUserSalaryAndBudgetInFirestore,
} from "@/features/persistence/firestore-ledger-service";
import { TransactionsWorkspaceView } from "@/features/transactions/components/transactions-workspace-view";

export default function PersonalTransactionsPage() {
  const router = useRouter();
  const { user, loading: authLoading, onboardingStatus, signOutUser, getIdToken } =
    useAuth();

  const [ledger, setLedger] = useState<FinancialLedgerState | null>(null);
  const [loadingData, setLoadingData] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchWorkspace = useCallback(async () => {
    if (!user) return;
    setLoadingData(true);
    setLoadError(null);
    try {
      const ws = await loadUserFinancialWorkspace(user.uid, user.displayName);
      setLedger(ws.ledger);
    } catch {
      setLoadError(
        "Could not sync your private transactions workspace from Cloud Firestore. Check your connection and Firestore security rules."
      );
    } finally {
      setLoadingData(false);
    }
  }, [user]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (!user.emailVerified) {
      router.replace("/verify-email");
      return;
    }
    if (onboardingStatus === "incomplete") {
      router.replace("/onboarding");
      return;
    }
    void fetchWorkspace();
  }, [authLoading, fetchWorkspace, onboardingStatus, router, user]);

  const handleSignOut = async () => {
    await signOutUser();
    router.replace("/");
  };

  if (authLoading || loadingData) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F9FC] px-4">
        <Loader2 className="h-6 w-6 animate-spin text-[#007A38]" />
        <p className="mt-3 text-sm font-medium text-[#041335]">
          Loading your transactions &amp; statement intelligence...
        </p>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  if (loadError || !ledger) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F9FC] px-4 text-center">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xs">
          <AlertCircle className="mx-auto h-7 w-7 text-amber-600" />
          <h1 className="mt-4 text-lg font-semibold text-[#041335]">
            Transactions Sync Interrupted
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
            {loadError ?? "Unable to load your financial transactions."}
          </p>
          <div className="mt-6 flex justify-center gap-2.5">
            <Button
              type="button"
              variant="default"
              onClick={() => void fetchWorkspace()}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleSignOut()}
            >
              Sign out
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <TransactionsWorkspaceView
      workspaceMode="personal"
      ledger={ledger}
      userProfile={user}
      getAuthToken={getIdToken}
      onSignOut={() => void handleSignOut()}
      onAddTransaction={async (input) => {
        const next = await recordUserTransactionInFirestore(
          user.uid,
          ledger,
          input
        );
        setLedger(next);
      }}
      onEditTransaction={async (id, patch) => {
        const next = await editUserTransactionInFirestore(
          user.uid,
          ledger,
          id,
          patch
        );
        setLedger(next);
      }}
      onDeleteTransaction={async (id) => {
        const next = await deleteUserTransactionFromFirestore(
          user.uid,
          ledger,
          id
        );
        setLedger(next);
      }}
      onImportBatch={async (params) => {
        const next = await commitApprovedImportBatchToFirestore({
          authUid: user.uid,
          currentLedger: ledger,
          ...params,
        });
        setLedger(next);
      }}
      onSaveMerchantRule={async (rule, applyToExisting = true) => {
        const next = await saveUserMerchantRuleInFirestore(
          user.uid,
          ledger,
          rule,
          applyToExisting
        );
        setLedger(next);
      }}
      onDeleteMerchantRule={async (ruleId) => {
        const next = await deleteUserMerchantRuleFromFirestore(
          user.uid,
          ledger,
          ruleId
        );
        setLedger(next);
      }}
      onReviewRisk={async (id, decision) => {
        const next = await updateUserRiskDecisionInFirestore(
          user.uid,
          ledger,
          id,
          decision
        );
        setLedger(next);
      }}
      onPromoteRecurringToObligation={async (candidate) => {
        const next = await promoteRecurringCandidateToObligationInFirestore(
          user.uid,
          ledger,
          candidate
        );
        setLedger(next);
      }}
      onUpdateSalaryAndBudget={async (update) => {
        const next = await updateUserSalaryAndBudgetInFirestore(
          user.uid,
          ledger,
          update
        );
        setLedger(next);
      }}
    />
  );
}
