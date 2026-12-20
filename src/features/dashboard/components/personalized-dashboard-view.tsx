"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Landmark, Loader2, RefreshCw, SlidersHorizontal } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { AccountSummaryCards } from "@/features/accounts/components/account-summary-cards";
import { GeminiInsightCard } from "@/features/ai-insights/components/gemini-insight-card";
import { useAuth } from "@/features/auth/auth-context";
import { SalaryAllocationCard } from "@/features/budget-salary/components/salary-allocation-card";
import { SalaryBudgetEditorModal } from "@/features/budget-salary/components/salary-budget-editor-modal";
import { UpcomingBillsCard } from "@/features/budget-salary/components/upcoming-bills-card";
import { CategoryBreakdownCard } from "@/features/dashboard/components/category-breakdown-card";
import { FinancialAlertsBanner } from "@/features/dashboard/components/financial-alerts-banner";
import { HeroKpiGrid } from "@/features/dashboard/components/hero-kpi-grid";
import { IncomeExpenseChart } from "@/features/dashboard/components/income-expense-chart";
import { SafeToSpendExplainer } from "@/features/dashboard/components/safe-to-spend-explainer";
import { SavingsGoalsCard } from "@/features/dashboard/components/savings-goals-card";
import {
  calculateCategoryBreakdown,
  calculateMonthlyCashflowTrend,
  calculateSafeToSpend,
  deriveFinancialAlerts,
} from "@/features/finance/engine/safe-to-spend";
import type {
  AddTransactionInput,
  SalaryBudgetUpdateInput,
} from "@/features/finance/schemas";
import type { FinancialLedgerState } from "@/features/finance/types";
import {
  loadUserFinancialWorkspace,
  payUserObligationInFirestore,
  recordUserTransactionInFirestore,
  updateUserRiskDecisionInFirestore,
  updateUserSalaryAndBudgetInFirestore,
} from "@/features/persistence/firestore-ledger-service";
import { AddTransactionModal } from "@/features/transactions/components/add-transaction-modal";
import { RecentTransactionsCard } from "@/features/transactions/components/recent-transactions-card";

const MONTH_NAMES: Record<string, string> = {
  "01": "Jan",
  "02": "Feb",
  "03": "Mar",
  "04": "Apr",
  "05": "May",
  "06": "Jun",
  "07": "Jul",
  "08": "Aug",
  "09": "Sep",
  "10": "Oct",
  "11": "Nov",
  "12": "Dec",
};

export function PersonalizedDashboardView() {
  const router = useRouter();
  const {
    user,
    loading: authLoading,
    signOutUser,
    getIdToken,
  } = useAuth();

  const [ledger, setLedger] = useState<FinancialLedgerState | null>(null);
  const [hasAnyData, setHasAnyData] = useState(false);
  const [loadingData, setLoadingData] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [isFormulaExpanded, setIsFormulaExpanded] = useState(true);
  const [addTxnOpen, setAddTxnOpen] = useState(false);
  const [budgetEditorOpen, setBudgetEditorOpen] = useState(false);

  const fetchWorkspace = useCallback(async () => {
    if (!user) return;
    setLoadingData(true);
    setLoadError(null);
    try {
      const ws = await loadUserFinancialWorkspace(user.uid, user.displayName);
      if (!ws.profile || !ws.profile.onboardingCompleted) {
        router.replace("/onboarding");
        return;
      }
      setLedger(ws.ledger);
      setHasAnyData(ws.hasAnyFinancialData);
    } catch {
      setLoadError(
        "Unable to load your financial workspace from Firestore. Verify your internet connection and Firestore rules."
      );
    } finally {
      setLoadingData(false);
    }
  }, [router, user]);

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
    void fetchWorkspace();
  }, [authLoading, fetchWorkspace, router, user]);

  const handleSignOut = async () => {
    await signOutUser();
    router.replace("/login");
  };

  const handleAddTransaction = async (input: AddTransactionInput) => {
    if (!user || !ledger) return;
    setSyncError(null);
    try {
      const updated = await recordUserTransactionInFirestore(
        user.uid,
        ledger,
        input
      );
      setLedger(updated);
      setHasAnyData(true);
    } catch {
      setSyncError("Could not save transaction to Firestore. Please retry.");
    }
  };

  const handlePayObligation = async (obligationId: string) => {
    if (!user || !ledger) return;
    setSyncError(null);
    try {
      const updated = await payUserObligationInFirestore(
        user.uid,
        ledger,
        obligationId
      );
      setLedger(updated);
    } catch {
      setSyncError("Could not update bill payment in Firestore. Please retry.");
    }
  };

  const handleSalaryBudgetUpdate = async (update: SalaryBudgetUpdateInput) => {
    if (!user || !ledger) return;
    setSyncError(null);
    try {
      const updated = await updateUserSalaryAndBudgetInFirestore(
        user.uid,
        ledger,
        update
      );
      setLedger(updated);
      setHasAnyData(true);
    } catch {
      setSyncError("Could not save budget changes to Firestore. Please retry.");
    }
  };

  const handleRiskReview = async (
    txnId: string,
    decision: "confirmed_safe" | "marked_suspicious"
  ) => {
    if (!user || !ledger) return;
    setSyncError(null);
    try {
      const updated = await updateUserRiskDecisionInFirestore(
        user.uid,
        ledger,
        txnId,
        decision
      );
      setLedger(updated);
    } catch {
      setSyncError("Could not update transaction status in Firestore.");
    }
  };

  const breakdown = useMemo(
    () => (ledger ? calculateSafeToSpend(ledger) : null),
    [ledger]
  );
  const cashflowTrend = useMemo(
    () => (ledger ? calculateMonthlyCashflowTrend(ledger) : []),
    [ledger]
  );
  const activeCategories = useMemo(
    () =>
      ledger
        ? calculateCategoryBreakdown(ledger, ledger.config.activeCycleMonth)
        : [],
    [ledger]
  );
  const alerts = useMemo(
    () => (ledger && breakdown ? deriveFinancialAlerts(ledger, breakdown) : []),
    [breakdown, ledger]
  );

  if (authLoading || loadingData) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F9FC] px-4">
        <Loader2 className="h-6 w-6 animate-spin text-[#007A38]" />
        <p className="mt-3 text-sm font-medium text-[#041335]">
          Loading your private financial workspace...
        </p>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  if (loadError || !ledger || !breakdown) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F9FC] px-4 text-center">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xs">
          <AlertCircle className="mx-auto h-7 w-7 text-amber-600" />
          <h1 className="mt-4 text-lg font-semibold text-[#041335]">
            Workspace Sync Interrupted
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
            {loadError ?? "Your financial data could not be retrieved."}
          </p>
          <div className="mt-6 flex justify-center gap-2.5">
            <Button
              type="button"
              variant="default"
              onClick={() => void fetchWorkspace()}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry</span>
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

  const [year, month] = ledger.config.activeCycleMonth.split("-");
  const activeCycleLabel = `${MONTH_NAMES[month ?? ""] ?? month ?? ""} ${year ?? ""}`.trim();
  const bankAccountsOnly = ledger.accounts.filter(
    (a) => a.accountType !== "cash_wallet"
  );
  const unpaidCount = ledger.obligations.filter(
    (o) => o.allocatedPaise - o.paidPaise > 0
  ).length;

  return (
    <AppShell
      workspaceMode="personal"
      userProfile={user}
      onSignOut={() => void handleSignOut()}
      userDisplayName={ledger.config.userDisplayName}
      city={ledger.config.city}
      activeCycleLabel={activeCycleLabel}
      healthStatus={breakdown.healthStatus}
      healthLabel={breakdown.healthLabel}
      onOpenAddTransaction={
        bankAccountsOnly.length > 0 ? () => setAddTxnOpen(true) : undefined
      }
      onOpenBudgetEditor={() => setBudgetEditorOpen(true)}
    >
      <div className="space-y-6 pb-10">
        {syncError && (
          <div
            role="alert"
            className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900"
          >
            <span>{syncError}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void fetchWorkspace()}
            >
              Reload
            </Button>
          </div>
        )}

        {/* Helpful Empty State when user has zero accounts/data (never falls back to demo data) */}
        {!hasAnyData ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 sm:p-12 text-center shadow-2xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#00B44C]/10 text-[#007A38]">
              <Landmark className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-xl font-semibold text-[#041335]">
              Add your first account to calculate Safe-to-Spend
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#64748B]">
              Your workspace is completely empty—FinGuard never substitutes
              sample figures into your personal account. Configure your accounts,
              salary, and recurring bills to unlock live spending clarity.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Button asChild variant="default">
                <Link href="/settings#accounts">
                  <Landmark className="h-4 w-4" />
                  <span>Add Bank Accounts in Settings</span>
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/onboarding">
                  <SlidersHorizontal className="h-4 w-4 text-[#007A38]" />
                  <span>Open Guided Setup</span>
                </Link>
              </Button>
            </div>
          </div>
        ) : (
          <>
            <HeroKpiGrid
              workspaceMode="personal"
              breakdown={breakdown}
              bankAccountCount={bankAccountsOnly.length}
              unpaidObligationCount={unpaidCount}
              isFormulaExpanded={isFormulaExpanded}
              onToggleFormula={() => setIsFormulaExpanded((v) => !v)}
            />

            <SafeToSpendExplainer
              breakdown={breakdown}
              expanded={isFormulaExpanded}
              onToggle={() => setIsFormulaExpanded((v) => !v)}
            />

            <FinancialAlertsBanner alerts={alerts} breakdown={breakdown} />

            <SalaryAllocationCard
              breakdown={breakdown}
              monthlySalaryPaise={ledger.config.monthlyNetSalaryPaise}
              onOpenEditor={() => setBudgetEditorOpen(true)}
            />

            <GeminiInsightCard
              scope="personal"
              getAuthToken={getIdToken}
              ledger={ledger}
              breakdown={breakdown}
              categories={activeCategories}
            />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <IncomeExpenseChart data={cashflowTrend} />
              </div>
              <div className="lg:col-span-5">
                <CategoryBreakdownCard ledger={ledger} />
              </div>
            </div>

            <AccountSummaryCards
              accounts={ledger.accounts}
              debitCards={ledger.debitCards}
              creditCards={ledger.creditCards}
              loans={ledger.loans}
              breakdown={breakdown}
              cashTrackingEnabled={ledger.config.cashTrackingEnabled}
            />

            <SavingsGoalsCard
              goals={ledger.goals ?? []}
              protectedSavingsPaise={breakdown.protectedSavingsPaise}
              monthlySavingsGoalPaise={
                breakdown.remainingSavingsReservationPaise
              }
            />

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              <div className="xl:col-span-6">
                <UpcomingBillsCard
                  obligations={ledger.obligations}
                  onPayObligation={(id) => void handlePayObligation(id)}
                  onOpenBudgetEditor={() => setBudgetEditorOpen(true)}
                />
              </div>
              <div className="xl:col-span-6">
                <RecentTransactionsCard
                  transactions={ledger.transactions}
                  accounts={ledger.accounts}
                  creditCards={ledger.creditCards}
                  onOpenAddTransaction={() => setAddTxnOpen(true)}
                  onReviewRisk={(id, dec) => void handleRiskReview(id, dec)}
                  transactionsWorkspaceHref="/transactions"
                />
              </div>
            </div>
          </>
        )}
      </div>

      {bankAccountsOnly.length > 0 && (
        <AddTransactionModal
          open={addTxnOpen}
          onOpenChange={setAddTxnOpen}
          ledger={ledger}
          onSubmitTransaction={(input) => void handleAddTransaction(input)}
        />
      )}

      <SalaryBudgetEditorModal
        open={budgetEditorOpen}
        onOpenChange={setBudgetEditorOpen}
        ledger={ledger}
        onSave={(upd) => void handleSalaryBudgetUpdate(upd)}
      />
    </AppShell>
  );
}
