"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-context";
import { FinancialConnectionsView } from "@/features/connections/components/financial-connections-view";
import type { FinancialLedgerState } from "@/features/finance/types";
import {
  deleteUserImportedDataBySourceInFirestore,
  ingestUserAaPayloadInFirestore,
  ingestUserFinancialMessageInFirestore,
  loadUserFinancialWorkspace,
  recordUserTransactionInFirestore,
  updateUserConnectionInFirestore,
  updateUserSalaryAndBudgetInFirestore,
} from "@/features/persistence/firestore-ledger-service";

export default function PersonalConnectionsPage() {
  const router = useRouter();
  const {
    user,
    loading: authLoading,
    onboardingStatus,
    signOutUser,
    getIdToken,
  } = useAuth();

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
      setLoadError("Unable to load Financial Connections from Firestore.");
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
          Loading Financial Connections Center...
        </p>
      </div>
    );
  }

  if (!user) return null;

  if (loadError || !ledger) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F9FC] px-4 text-center">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xs">
          <AlertCircle className="mx-auto h-7 w-7 text-amber-600" />
          <h1 className="mt-4 text-lg font-semibold text-[#041335]">
            Connections Sync Interrupted
          </h1>
          <p className="mt-2 text-xs text-[#64748B]">{loadError}</p>
          <div className="mt-6 flex justify-center gap-2.5">
            <Button
              type="button"
              variant="default"
              onClick={() => void fetchWorkspace()}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <FinancialConnectionsView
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
      onUpdateSalaryAndBudget={async (upd) => {
        const next = await updateUserSalaryAndBudgetInFirestore(
          user.uid,
          ledger,
          upd
        );
        setLedger(next);
      }}
      onIngestAaPayload={async (accounts, isAuth) => {
        const next = await ingestUserAaPayloadInFirestore({
          authUid: user.uid,
          currentLedger: ledger,
          accounts,
          isAuthoritativeBankFeed: isAuth,
        });
        setLedger(next);
      }}
      onIngestMessageText={async (rawText, sourceHint) => {
        const next = await ingestUserFinancialMessageInFirestore({
          authUid: user.uid,
          currentLedger: ledger,
          rawText,
          sourceHint,
        });
        setLedger(next);
      }}
      onUpdateConnection={async (connId, patch) => {
        const next = await updateUserConnectionInFirestore(
          user.uid,
          ledger,
          connId,
          patch
        );
        setLedger(next);
      }}
      onDeleteImportedBySource={async (sourceKind) => {
        const next = await deleteUserImportedDataBySourceInFirestore(
          user.uid,
          ledger,
          sourceKind
        );
        setLedger(next);
      }}
    />
  );
}
