"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-context";
import type { FinancialLedgerState } from "@/features/finance/types";
import {
  loadUserFinancialWorkspace,
  recordUserTransactionInFirestore,
  resolveUserSecurityAlertInFirestore,
  saveUserSecurityPreferencesInFirestore,
  updateUserRiskDecisionInFirestore,
  updateUserSalaryAndBudgetInFirestore,
} from "@/features/persistence/firestore-ledger-service";
import { FinGuardShieldView } from "@/features/security/components/finguard-shield-view";

export default function PersonalFinGuardShieldPage() {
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
        "Could not sync your private FinGuard Shield workspace from Cloud Firestore."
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
          Loading FinGuard Shield security posture...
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
            Security Workspace Sync Interrupted
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
            {loadError ?? "Unable to load FinGuard Shield."}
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
    <FinGuardShieldView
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
      onUpdateSalaryAndBudget={async (update) => {
        const next = await updateUserSalaryAndBudgetInFirestore(
          user.uid,
          ledger,
          update
        );
        setLedger(next);
      }}
      onReviewTransactionRisk={async (id, decision) => {
        const next = await updateUserRiskDecisionInFirestore(
          user.uid,
          ledger,
          id,
          decision
        );
        setLedger(next);
      }}
      onResolveSecurityAlert={async (alertId, status) => {
        const next = await resolveUserSecurityAlertInFirestore(
          user.uid,
          ledger,
          alertId,
          status
        );
        setLedger(next);
      }}
      onSaveSecurityPreferences={async (prefs) => {
        const next = await saveUserSecurityPreferencesInFirestore(
          user.uid,
          ledger,
          prefs
        );
        setLedger(next);
      }}
    />
  );
}
