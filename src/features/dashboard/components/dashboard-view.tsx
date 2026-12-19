"use client";

import React, { useMemo, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { AccountSummaryCards } from "@/features/accounts/components/account-summary-cards";
import { GeminiInsightCard } from "@/features/ai-insights/components/gemini-insight-card";
import { SalaryAllocationCard } from "@/features/budget-salary/components/salary-allocation-card";
import { SalaryBudgetEditorModal } from "@/features/budget-salary/components/salary-budget-editor-modal";
import { UpcomingBillsCard } from "@/features/budget-salary/components/upcoming-bills-card";
import { CategoryBreakdownCard } from "@/features/dashboard/components/category-breakdown-card";
import { FinancialAlertsBanner } from "@/features/dashboard/components/financial-alerts-banner";
import { HeroKpiGrid } from "@/features/dashboard/components/hero-kpi-grid";
import { IncomeExpenseChart } from "@/features/dashboard/components/income-expense-chart";
import { SafeToSpendExplainer } from "@/features/dashboard/components/safe-to-spend-explainer";
import { createInitialDemoLedgerState } from "@/features/finance/data/synthetic-indian-data";
import {
  calculateCategoryBreakdown,
  calculateMonthlyCashflowTrend,
  calculateSafeToSpend,
  deriveFinancialAlerts,
} from "@/features/finance/engine/safe-to-spend";
import { AddTransactionModal } from "@/features/transactions/components/add-transaction-modal";
import { RecentTransactionsCard } from "@/features/transactions/components/recent-transactions-card";
import { useFinGuardStore } from "@/store/use-finguard-store";

export function DashboardView() {
  const storeLedger = useFinGuardStore((s) => s.ledger);
  const hasHydrated = useFinGuardStore((s) => s.hasHydrated);
  const addTransaction = useFinGuardStore((s) => s.addTransaction);
  const payObligationRemaining = useFinGuardStore(
    (s) => s.payObligationRemaining
  );
  const updateSalaryAndBudget = useFinGuardStore(
    (s) => s.updateSalaryAndBudget
  );
  const reviewFlaggedTransaction = useFinGuardStore(
    (s) => s.reviewFlaggedTransaction
  );
  const resetDemoData = useFinGuardStore((s) => s.resetDemoData);

  const fallbackInitialLedger = useMemo(
    () => createInitialDemoLedgerState(),
    []
  );
  const ledger = hasHydrated ? storeLedger : fallbackInitialLedger;

  const [isFormulaExpanded, setIsFormulaExpanded] = useState(true);
  const [addTxnOpen, setAddTxnOpen] = useState(false);
  const [budgetEditorOpen, setBudgetEditorOpen] = useState(false);

  const breakdown = useMemo(() => calculateSafeToSpend(ledger), [ledger]);
  const cashflowTrend = useMemo(
    () => calculateMonthlyCashflowTrend(ledger),
    [ledger]
  );
  const activeCategories = useMemo(
    () => calculateCategoryBreakdown(ledger, ledger.config.activeCycleMonth),
    [ledger]
  );
  const alerts = useMemo(
    () => deriveFinancialAlerts(ledger, breakdown),
    [ledger, breakdown]
  );

  const bankAccountCount = ledger.accounts.filter(
    (a) => a.accountType !== "cash_wallet"
  ).length;
  const unpaidObligationCount = ledger.obligations.filter(
    (o) => o.allocatedPaise - o.paidPaise > 0
  ).length;

  const activeCycleLabel = useMemo(() => {
    const [year, month] = ledger.config.activeCycleMonth.split("-");
    const monthNames: Record<string, string> = {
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
    return `${monthNames[month ?? ""] ?? month ?? ""} ${year ?? ""}`.trim();
  }, [ledger.config.activeCycleMonth]);

  return (
    <AppShell
      userDisplayName={ledger.config.userDisplayName}
      city={ledger.config.city}
      activeCycleLabel={activeCycleLabel}
      healthStatus={breakdown.healthStatus}
      healthLabel={breakdown.healthLabel}
      onOpenAddTransaction={() => setAddTxnOpen(true)}
      onOpenBudgetEditor={() => setBudgetEditorOpen(true)}
      onResetDemo={resetDemoData}
    >
      <div className="space-y-6 pb-10">
        {/* 1. Prominent Top-Priority KPI Row */}
        <HeroKpiGrid
          breakdown={breakdown}
          bankAccountCount={bankAccountCount}
          unpaidObligationCount={unpaidObligationCount}
          isFormulaExpanded={isFormulaExpanded}
          onToggleFormula={() => setIsFormulaExpanded((v) => !v)}
        />

        {/* 2. Expandable Safe-to-Spend Calculation Waterfall */}
        <SafeToSpendExplainer
          breakdown={breakdown}
          expanded={isFormulaExpanded}
          onToggle={() => setIsFormulaExpanded((v) => !v)}
        />

        {/* 3. Contextual Risk & Shortfall Alerts */}
        <FinancialAlertsBanner alerts={alerts} breakdown={breakdown} />

        {/* 4. Salary Allocation Stacked Bar */}
        <SalaryAllocationCard
          breakdown={breakdown}
          monthlySalaryPaise={ledger.config.monthlyNetSalaryPaise}
          onOpenEditor={() => setBudgetEditorOpen(true)}
        />

        {/* 5. Gemini Financial Guardian (Real Server-Only Gemini API Integration) */}
        <GeminiInsightCard
          ledger={ledger}
          breakdown={breakdown}
          categories={activeCategories}
        />

        {/* 6. Cashflow Trend + Horizontal Category Breakdown */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <IncomeExpenseChart data={cashflowTrend} />
          </div>
          <div className="lg:col-span-5">
            <CategoryBreakdownCard ledger={ledger} />
          </div>
        </div>

        {/* 7. Multi-Bank Accounts, Credit Cards & Loan Summary */}
        <AccountSummaryCards
          accounts={ledger.accounts}
          debitCards={ledger.debitCards}
          creditCards={ledger.creditCards}
          loans={ledger.loans}
          breakdown={breakdown}
          cashTrackingEnabled={ledger.config.cashTrackingEnabled}
        />

        {/* 8. Upcoming Reserved Obligations + Recent Transactions Feed */}
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="xl:col-span-6">
            <UpcomingBillsCard
              obligations={ledger.obligations}
              onPayObligation={(id) => payObligationRemaining(id)}
              onOpenBudgetEditor={() => setBudgetEditorOpen(true)}
            />
          </div>
          <div className="xl:col-span-6">
            <RecentTransactionsCard
              transactions={ledger.transactions}
              accounts={ledger.accounts}
              creditCards={ledger.creditCards}
              onOpenAddTransaction={() => setAddTxnOpen(true)}
              onReviewRisk={reviewFlaggedTransaction}
            />
          </div>
        </div>
      </div>

      {/* Interactive Modals */}
      <AddTransactionModal
        open={addTxnOpen}
        onOpenChange={setAddTxnOpen}
        ledger={ledger}
        onSubmitTransaction={addTransaction}
      />

      <SalaryBudgetEditorModal
        open={budgetEditorOpen}
        onOpenChange={setBudgetEditorOpen}
        ledger={ledger}
        onSave={updateSalaryAndBudget}
      />
    </AppShell>
  );
}
