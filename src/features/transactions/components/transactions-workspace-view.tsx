"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BrainCircuit,
  Camera,
  Check,
  Download,
  FileUp,
  Filter,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import type { AuthProfile } from "@/features/auth/auth-context";
import { SalaryBudgetEditorModal } from "@/features/budget-salary/components/salary-budget-editor-modal";
import {
  DETAILED_CATEGORY_LABELS,
  PAYMENT_MODE_LABELS,
  SPENDING_PURPOSE_LABELS,
} from "@/features/finance/constants";
import { formatINR, paiseToRupees, rupeesToPaise } from "@/features/finance/currency";
import type { EditTransactionPatch } from "@/features/finance/engine/ledger-mutations";
import { calculateSafeToSpend } from "@/features/finance/engine/safe-to-spend";
import type {
  AddTransactionInput,
  SalaryBudgetUpdateInput,
} from "@/features/finance/schemas";
import type {
  DetailedTransactionCategory,
  FinancialLedgerState,
  MerchantMemoryRule,
  RecurringPaymentCandidate,
  SpendingPurpose,
  Transaction,
} from "@/features/finance/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, SelectNative } from "@/components/ui/input";
import {
  computeExpenseAndBehaviorAnalytics,
  resolveDetailedCategory,
  resolveSpendingPurpose,
} from "../engine/analytics-and-behavior";
import { detectRecurringPayments } from "../engine/recurring-detector";
import type {
  BalanceReconciliationMode,
  StagedImportTransaction,
} from "../types";
import { AddTransactionModal } from "./add-transaction-modal";
import { ExpenseAnalyticsPanel } from "./expense-analytics-panel";
import { ImportStatementWizardModal } from "./import-statement-wizard-modal";
import { MerchantMemoryModal } from "./merchant-memory-modal";
import { cn } from "@/lib/utils";

interface TransactionsWorkspaceViewProps {
  workspaceMode: "demo" | "personal";
  ledger: FinancialLedgerState;
  userProfile?: AuthProfile | null;
  getAuthToken?: () => Promise<string | null>;
  onSignOut?: () => void;
  onResetDemo?: () => void;
  onAddTransaction: (input: AddTransactionInput) => void | Promise<void>;
  onEditTransaction: (
    transactionId: string,
    patch: EditTransactionPatch
  ) => void | Promise<void>;
  onDeleteTransaction: (transactionId: string) => void | Promise<void>;
  onImportBatch: (params: {
    approvedRows: StagedImportTransaction[];
    targetAccountOrCardId: string;
    reconciliationMode: BalanceReconciliationMode;
    fileName: string;
    sourceFormat: "csv" | "xlsx" | "pdf" | "image_receipt";
  }) => void | Promise<void>;
  onSaveMerchantRule: (
    rule: MerchantMemoryRule,
    applyToExisting?: boolean
  ) => void | Promise<void>;
  onDeleteMerchantRule: (ruleId: string) => void | Promise<void>;
  onReviewRisk: (
    transactionId: string,
    decision: "confirmed_safe" | "marked_suspicious" | "dismissed"
  ) => void | Promise<void>;
  onPromoteRecurringToObligation: (
    candidate: RecurringPaymentCandidate
  ) => void | Promise<void>;
  onUpdateSalaryAndBudget: (
    update: SalaryBudgetUpdateInput
  ) => void | Promise<void>;
}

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

export function TransactionsWorkspaceView({
  workspaceMode,
  ledger,
  userProfile,
  getAuthToken,
  onSignOut,
  onResetDemo,
  onAddTransaction,
  onEditTransaction,
  onDeleteTransaction,
  onImportBatch,
  onSaveMerchantRule,
  onDeleteMerchantRule,
  onReviewRisk,
  onPromoteRecurringToObligation,
  onUpdateSalaryAndBudget,
}: TransactionsWorkspaceViewProps) {
  const [activeTab, setActiveTab] = useState<"ledger" | "analytics">("ledger");

  // Modals
  const [addTxnOpen, setAddTxnOpen] = useState(false);
  const [budgetEditorOpen, setBudgetEditorOpen] = useState(false);
  const [importWizardOpen, setImportWizardOpen] = useState(false);
  const [importInitialMode, setImportInitialMode] = useState<
    "statement" | "receipt"
  >("statement");
  const [merchantModalOpen, setMerchantModalOpen] = useState(false);
  const [seedTxnForRule, setSeedTxnForRule] = useState<Transaction | null>(
    null
  );

  const [editingTxn, setEditingTxn] = useState<Transaction | null>(null);
  const [editMerchant, setEditMerchant] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editAmountStr, setEditAmountStr] = useState("");
  const [editCategory, setEditCategory] =
    useState<DetailedTransactionCategory>("other");
  const [editPurpose, setEditPurpose] = useState<SpendingPurpose>("discretionary");

  const [deletingTxn, setDeletingTxn] = useState<Transaction | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [accountFilter, setAccountFilter] = useState("all");
  const [modeFilter, setModeFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [directionFilter, setDirectionFilter] = useState<
    "all" | "income" | "expense" | "transfers"
  >("all");
  const [minAmountStr, setMinAmountStr] = useState("");
  const [maxAmountStr, setMaxAmountStr] = useState("");
  const [riskFilter, setRiskFilter] = useState<
    "all" | "flagged" | "high" | "review_recommended"
  >("all");
  const [sourceFilter, setSourceFilter] = useState("all");

  // Pagination
  const [pageSize, setPageSize] = useState(25);
  const [currentPage, setCurrentPage] = useState(1);

  const breakdown = useMemo(() => calculateSafeToSpend(ledger), [ledger]);

  const analytics = useMemo(
    () =>
      computeExpenseAndBehaviorAnalytics(ledger, {
        startDateIso: startDate || undefined,
        endDateIso: endDate || undefined,
      }),
    [ledger, startDate, endDate]
  );

  const recurringCandidates = useMemo(
    () => detectRecurringPayments(ledger.transactions, ledger.obligations),
    [ledger.transactions, ledger.obligations]
  );

  const accountMap = useMemo(
    () => new Map(ledger.accounts.map((a) => [a.id, a])),
    [ledger.accounts]
  );
  const cardMap = useMemo(
    () => new Map(ledger.creditCards.map((c) => [c.id, c])),
    [ledger.creditCards]
  );

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const minPaise =
      minAmountStr.trim() && Number.isFinite(Number(minAmountStr))
        ? rupeesToPaise(Number(minAmountStr))
        : null;
    const maxPaise =
      maxAmountStr.trim() && Number.isFinite(Number(maxAmountStr))
        ? rupeesToPaise(Number(maxAmountStr))
        : null;

    return ledger.transactions.filter((t) => {
      const dateIso = t.transactionDateIso ?? t.timestampIso.slice(0, 10);
      if (startDate && dateIso < startDate) return false;
      if (endDate && dateIso > endDate) return false;

      if (accountFilter !== "all") {
        const matchesAccount =
          t.sourceAccountId === accountFilter ||
          t.destinationAccountId === accountFilter ||
          t.creditCardId === accountFilter;
        if (!matchesAccount) return false;
      }

      if (modeFilter !== "all" && t.paymentMode !== modeFilter) return false;

      const detCat = resolveDetailedCategory(t);
      if (categoryFilter !== "all" && detCat !== categoryFilter) return false;

      if (directionFilter === "income") {
        if (t.kind !== "income" && t.kind !== "refund") return false;
      } else if (directionFilter === "expense") {
        if (t.kind !== "expense" && t.kind !== "obligation_payment")
          return false;
      } else if (directionFilter === "transfers") {
        if (
          t.kind !== "internal_transfer" &&
          t.kind !== "atm_withdrawal" &&
          t.kind !== "credit_card_repayment"
        ) {
          return false;
        }
      }

      if (minPaise !== null && t.amountPaise < minPaise) return false;
      if (maxPaise !== null && t.amountPaise > maxPaise) return false;

      if (riskFilter === "flagged") {
        if (
          t.riskStatus !== "flagged_review" &&
          t.riskStatus !== "marked_suspicious"
        ) {
          return false;
        }
      } else if (riskFilter === "high") {
        if (t.riskTier !== "high" && (t.riskScore ?? 0) < 70) return false;
      } else if (riskFilter === "review_recommended") {
        if (
          t.riskTier !== "review_recommended" &&
          ((t.riskScore ?? 0) < 35 || (t.riskScore ?? 0) >= 70)
        ) {
          return false;
        }
      }

      const src = t.importSource ?? "manual";
      if (sourceFilter !== "all" && src !== sourceFilter) return false;

      if (q) {
        const hay = `${t.merchant} ${t.description} ${t.transactionReference ?? ""} ${t.upiReference ?? ""} ${DETAILED_CATEGORY_LABELS[detCat]}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [
    ledger.transactions,
    searchQuery,
    startDate,
    endDate,
    accountFilter,
    modeFilter,
    categoryFilter,
    directionFilter,
    minAmountStr,
    maxAmountStr,
    riskFilter,
    sourceFilter,
  ]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredTransactions.length / pageSize)
  );
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredTransactions.slice(start, start + pageSize);
  }, [filteredTransactions, safePage, pageSize]);

  const clearFilters = () => {
    setSearchQuery("");
    setStartDate("");
    setEndDate("");
    setAccountFilter("all");
    setModeFilter("all");
    setCategoryFilter("all");
    setDirectionFilter("all");
    setMinAmountStr("");
    setMaxAmountStr("");
    setRiskFilter("all");
    setSourceFilter("all");
    setCurrentPage(1);
  };

  const handleExportCsv = () => {
    const header = [
      "Date",
      "Time",
      "Merchant",
      "Description",
      "Direction",
      "Amount_INR",
      "Category",
      "Purpose",
      "Payment_Method",
      "Reference",
      "Source",
      "Risk_Status",
    ];

    const escCsv = (val: string | number | undefined) => {
      const s = String(val ?? "");
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };

    const lines = [header.join(",")];
    for (const t of filteredTransactions) {
      const dateStr = t.transactionDateIso ?? t.timestampIso.slice(0, 10);
      const timeStr = t.hasExplicitTime ? (t.transactionTime ?? "") : "";
      const dir =
        t.kind === "income" || t.kind === "refund" ? "CREDIT" : "DEBIT";
      const det = resolveDetailedCategory(t);
      const purp = resolveSpendingPurpose(t);
      lines.push(
        [
          dateStr,
          timeStr,
          t.merchant,
          t.description,
          dir,
          paiseToRupees(t.amountPaise).toFixed(2),
          DETAILED_CATEGORY_LABELS[det],
          SPENDING_PURPOSE_LABELS[purp],
          PAYMENT_MODE_LABELS[t.paymentMode],
          t.transactionReference || t.upiReference || "",
          t.importSource ?? "manual",
          t.riskStatus ?? "normal",
        ]
          .map(escCsv)
          .join(",")
      );
    }

    const blob = new Blob([lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `finguard-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openEditModal = (txn: Transaction) => {
    setEditingTxn(txn);
    setEditMerchant(txn.merchant);
    setEditDesc(txn.description);
    setEditDate(txn.transactionDateIso ?? txn.timestampIso.slice(0, 10));
    setEditAmountStr(String(paiseToRupees(txn.amountPaise)));
    setEditCategory(resolveDetailedCategory(txn));
    setEditPurpose(resolveSpendingPurpose(txn));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTxn) return;
    const amt = Number(editAmountStr);
    if (!Number.isFinite(amt) || amt <= 0) return;

    await onEditTransaction(editingTxn.id, {
      merchant: editMerchant,
      description: editDesc,
      transactionDateIso: editDate,
      amountPaise: rupeesToPaise(amt),
      detailedCategory: editCategory,
      spendingPurpose: editPurpose,
    });
    setEditingTxn(null);
  };

  const handleConfirmDelete = async () => {
    if (!deletingTxn) return;
    await onDeleteTransaction(deletingTxn.id);
    setDeletingTxn(null);
  };

  const resolveAccountBadge = (txn: Transaction): string => {
    if (txn.creditCardId) {
      const cc = cardMap.get(txn.creditCardId);
      return cc ? `${cc.issuerName} CC ${cc.maskedCardNumber}` : "Credit Card";
    }
    if (txn.sourceAccountId) {
      const acc = accountMap.get(txn.sourceAccountId);
      return acc
        ? `${acc.shortCode} ${acc.maskedAccountNumber}`
        : "Bank Account";
    }
    return "Ledger";
  };

  const [yr, mo] = ledger.config.activeCycleMonth.split("-");
  const activeCycleLabel = `${MONTH_NAMES[mo ?? ""] ?? mo ?? ""} ${yr ?? ""}`.trim();

  return (
    <AppShell
      userDisplayName={ledger.config.userDisplayName}
      city={ledger.config.city}
      activeCycleLabel={activeCycleLabel}
      healthStatus={breakdown.healthStatus}
      healthLabel={breakdown.healthLabel}
      onOpenAddTransaction={() => setAddTxnOpen(true)}
      onOpenBudgetEditor={() => setBudgetEditorOpen(true)}
      onResetDemo={onResetDemo}
      workspaceMode={workspaceMode}
      userProfile={userProfile}
      onSignOut={onSignOut}
      initialSection="transactions"
    >
      <div className="space-y-6 pb-12">
        {/* Page Header + Functional Actions */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#041335] sm:text-2xl">
              Transactions &amp; Statement Intelligence
            </h1>
            <p className="mt-0.5 text-xs text-[#64748B] sm:text-sm">
              Import CSV, Excel, PDF statements or UPI receipts, teach merchant
              memory, and inspect Safe-to-Spend impact ({formatINR(breakdown.safeToSpendPaise)} safe to spend).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="default"
              size="sm"
              data-testid="open-import-statement-btn"
              onClick={() => {
                setImportInitialMode("statement");
                setImportWizardOpen(true);
              }}
            >
              <FileUp className="h-3.5 w-3.5" />
              Import Statement
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setImportInitialMode("receipt");
                setImportWizardOpen(true);
              }}
            >
              <Camera className="h-3.5 w-3.5 text-[#007A38]" />
              Scan Receipt
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setAddTxnOpen(true)}
            >
              <Plus className="h-3.5 w-3.5 text-[#007A38]" />
              Add Transaction
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSeedTxnForRule(null);
                setMerchantModalOpen(true);
              }}
            >
              <BrainCircuit className="h-3.5 w-3.5 text-[#007A38]" />
              Merchant Rules ({(ledger.merchantRules ?? []).length})
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
          </div>
        </div>

        {/* 8 Required Summary KPIs */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
          <div className="rounded-xl border border-slate-200/90 bg-white p-3 shadow-2xs">
            <p className="text-[11px] font-medium text-slate-500">
              Total Income
            </p>
            <p className="mt-1 font-mono text-sm font-bold text-[#007A38]">
              {formatINR(analytics.kpis.totalIncomePaise)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/90 bg-white p-3 shadow-2xs">
            <p className="text-[11px] font-medium text-slate-500">
              Total Expenses
            </p>
            <p className="mt-1 font-mono text-sm font-bold text-[#041335]">
              {formatINR(analytics.kpis.totalExpensesPaise)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/90 bg-white p-3 shadow-2xs">
            <p className="text-[11px] font-medium text-slate-500">
              Net Cash Flow
            </p>
            <p
              className={cn(
                "mt-1 font-mono text-sm font-bold",
                analytics.kpis.netCashFlowPaise >= 0
                  ? "text-[#007A38]"
                  : "text-red-700"
              )}
            >
              {analytics.kpis.netCashFlowPaise >= 0 ? "+" : ""}
              {formatINR(analytics.kpis.netCashFlowPaise)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/90 bg-white p-3 shadow-2xs">
            <p className="text-[11px] font-medium text-slate-500">
              Transactions
            </p>
            <p className="mt-1 font-mono text-sm font-bold text-[#041335]">
              {analytics.kpis.transactionCount}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/90 bg-white p-3 shadow-2xs">
            <p className="text-[11px] font-medium text-slate-500">
              Avg Daily Spend
            </p>
            <p className="mt-1 font-mono text-sm font-bold text-[#041335]">
              {formatINR(analytics.kpis.averageDailyExpenditurePaise)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/90 bg-white p-3 shadow-2xs">
            <p className="text-[11px] font-medium text-slate-500">
              Largest Expense
            </p>
            <p className="mt-1 truncate font-mono text-sm font-bold text-[#041335]">
              {analytics.kpis.largestExpense
                ? formatINR(analytics.kpis.largestExpense.amountPaise)
                : "₹0"}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/90 bg-white p-3 shadow-2xs">
            <p className="text-[11px] font-medium text-slate-500">
              Uncategorized
            </p>
            <p className="mt-1 font-mono text-sm font-bold text-amber-700">
              {analytics.kpis.uncategorizedCount}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/90 bg-white p-3 shadow-2xs">
            <p className="text-[11px] font-medium text-slate-500">
              Flagged Risk
            </p>
            <p className="mt-1 font-mono text-sm font-bold text-red-700">
              {analytics.kpis.flaggedCount}
            </p>
          </div>
        </div>

        {/* Workspace Mode Switcher: Ledger vs Analytics & Behavior */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("ledger")}
              className={cn(
                "rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                activeTab === "ledger"
                  ? "bg-[#041335] text-white"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              )}
            >
              Transactions Ledger ({filteredTransactions.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("analytics")}
              data-testid="analytics-tab-btn"
              className={cn(
                "rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                activeTab === "analytics"
                  ? "bg-[#041335] text-white"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              )}
            >
              Analytics, Recurring &amp; Behavioral Intelligence
            </button>
          </div>

          {/* Date Range Filter shared across both tabs */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500 font-medium">Date Range:</span>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Start date"
              className="h-8 w-36 text-xs"
            />
            <span className="text-slate-400">to</span>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="End date"
              className="h-8 w-36 text-xs"
            />
          </div>
        </div>

        {activeTab === "analytics" ? (
          <ExpenseAnalyticsPanel
            analytics={analytics}
            recurringCandidates={recurringCandidates}
            onPromoteRecurringToObligation={onPromoteRecurringToObligation}
          />
        ) : (
          <div className="space-y-4">
            {/* Multi-Faceted Filter Card */}
            <Card>
              <CardHeader className="py-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <Filter className="h-3.5 w-3.5 text-[#007A38]" />
                    <span>Search &amp; Multi-Dimensional Filters</span>
                  </CardTitle>
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="text-xs font-medium text-[#007A38] hover:underline cursor-pointer"
                  >
                    Reset Filters
                  </button>
                </div>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-2.5 pb-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="relative sm:col-span-2">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Search merchant, narration, UPI ref, or category..."
                    className="h-8 pl-8 text-xs"
                  />
                </div>

                <SelectNative
                  value={accountFilter}
                  onChange={(e) => {
                    setAccountFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="h-8 text-xs py-0"
                >
                  <option value="all">All Accounts &amp; Cards</option>
                  {ledger.accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.institutionName} ({a.maskedAccountNumber})
                    </option>
                  ))}
                  {ledger.creditCards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.issuerName} CC ({c.maskedCardNumber})
                    </option>
                  ))}
                </SelectNative>

                <SelectNative
                  value={modeFilter}
                  onChange={(e) => {
                    setModeFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="h-8 text-xs py-0"
                >
                  <option value="all">All Payment Methods</option>
                  {Object.entries(PAYMENT_MODE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </SelectNative>

                <SelectNative
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="h-8 text-xs py-0"
                >
                  <option value="all">All 32 Categories</option>
                  {Object.entries(DETAILED_CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </SelectNative>

                <SelectNative
                  value={directionFilter}
                  onChange={(e) => {
                    setDirectionFilter(
                      e.target.value as typeof directionFilter
                    );
                    setCurrentPage(1);
                  }}
                  className="h-8 text-xs py-0"
                >
                  <option value="all">Income, Expenses &amp; Transfers</option>
                  <option value="expense">Expenses &amp; Bills Only</option>
                  <option value="income">Income &amp; Refunds Only</option>
                  <option value="transfers">Self Transfers &amp; CC Bills</option>
                </SelectNative>

                <div className="flex items-center gap-1.5">
                  <Input
                    type="number"
                    min={0}
                    value={minAmountStr}
                    onChange={(e) => {
                      setMinAmountStr(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Min ₹"
                    className="h-8 text-xs"
                  />
                  <Input
                    type="number"
                    min={0}
                    value={maxAmountStr}
                    onChange={(e) => {
                      setMaxAmountStr(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Max ₹"
                    className="h-8 text-xs"
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  <SelectNative
                    value={riskFilter}
                    onChange={(e) => {
                      setRiskFilter(e.target.value as typeof riskFilter);
                      setCurrentPage(1);
                    }}
                    className="h-8 text-xs py-0"
                  >
                    <option value="all">All Risk Levels</option>
                    <option value="flagged">Flagged / Suspicious</option>
                    <option value="high">High Risk</option>
                    <option value="review_recommended">Review Recommended</option>
                  </SelectNative>

                  <SelectNative
                    value={sourceFilter}
                    onChange={(e) => {
                      setSourceFilter(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="h-8 text-xs py-0"
                  >
                    <option value="all">All Sources</option>
                    <option value="manual">Manual</option>
                    <option value="csv">CSV</option>
                    <option value="xlsx">Excel</option>
                    <option value="pdf">PDF</option>
                    <option value="image_receipt">Receipt</option>
                  </SelectNative>
                </div>
              </CardContent>
            </Card>

            {/* Paginated Transactions List */}
            <Card>
              <CardHeader className="py-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-sm">
                      Recorded &amp; Imported Transactions
                    </CardTitle>
                    <CardDescription>
                      Showing {paginatedRows.length} of{" "}
                      {filteredTransactions.length} matching records
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-500">Rows per page:</span>
                    <SelectNative
                      value={String(pageSize)}
                      onChange={(e) => {
                        setPageSize(Number(e.target.value));
                        setCurrentPage(1);
                      }}
                      className="h-7 w-20 text-xs py-0"
                    >
                      <option value="25">25</option>
                      <option value="50">50</option>
                      <option value="100">100</option>
                    </SelectNative>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-2.5">
                {paginatedRows.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-500">
                    No transactions match the active filters. Import a statement
                    or adjust your filter criteria.
                  </div>
                ) : (
                  paginatedRows.map((txn) => {
                    const isInflow =
                      txn.kind === "income" || txn.kind === "refund";
                    const isTransfer =
                      txn.kind === "internal_transfer" ||
                      txn.kind === "atm_withdrawal";
                    const isFlagged = txn.riskStatus === "flagged_review";
                    const isSuspicious = txn.riskStatus === "marked_suspicious";
                    const detCat = resolveDetailedCategory(txn);
                    const purpose = resolveSpendingPurpose(txn);
                    const dateOnly =
                      txn.transactionDateIso ?? txn.timestampIso.slice(0, 10);

                    return (
                      <div
                        key={txn.id}
                        className={cn(
                          "rounded-xl border px-4 py-3 transition-colors",
                          isSuspicious
                            ? "border-red-300 bg-red-50/40"
                            : isFlagged
                              ? "border-amber-300 bg-amber-50/35"
                              : "border-slate-200/85 bg-white hover:border-slate-300"
                        )}
                      >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="flex items-start gap-3 min-w-0">
                            <div
                              className={cn(
                                "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                                isInflow
                                  ? "bg-emerald-50 text-[#007A38]"
                                  : isTransfer
                                    ? "bg-blue-50 text-blue-700"
                                    : "bg-slate-100 text-[#041335]"
                              )}
                            >
                              {isInflow ? (
                                <ArrowDownLeft className="h-4 w-4" />
                              ) : isTransfer ? (
                                <ArrowLeftRight className="h-4 w-4" />
                              ) : (
                                <ArrowUpRight className="h-4 w-4" />
                              )}
                            </div>

                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="text-sm font-semibold text-[#041335]">
                                  {txn.merchant}
                                </p>
                                <Badge
                                  variant="muted"
                                  className="text-[10px] px-1.5 py-0"
                                >
                                  {PAYMENT_MODE_LABELS[txn.paymentMode]}
                                </Badge>
                                <Badge
                                  variant={
                                    detCat === "other" ? "amber" : "emerald"
                                  }
                                  className="text-[10px] px-1.5 py-0"
                                >
                                  {DETAILED_CATEGORY_LABELS[detCat]}
                                </Badge>
                                <span className="text-[10px] text-slate-400">
                                  ({SPENDING_PURPOSE_LABELS[purpose]})
                                </span>
                                {txn.importSource &&
                                  txn.importSource !== "manual" && (
                                    <Badge
                                      variant="muted"
                                      className="text-[10px] px-1.5 py-0 uppercase"
                                    >
                                      {txn.importSource}
                                    </Badge>
                                  )}
                                {txn.isHistoricalReconciled && (
                                  <span className="text-[10px] text-slate-400">
                                    · Historical
                                  </span>
                                )}
                              </div>

                              <p className="mt-0.5 text-xs text-slate-500">
                                {txn.description}
                              </p>

                              <p className="mt-1 text-[11px] text-slate-400">
                                {resolveAccountBadge(txn)} · {dateOnly}
                                {txn.hasExplicitTime && txn.transactionTime
                                  ? ` · ${txn.transactionTime.slice(0, 5)} IST`
                                  : ""}
                                {txn.transactionReference || txn.upiReference
                                  ? ` · Ref ${txn.transactionReference || txn.upiReference}`
                                  : ""}
                              </p>
                            </div>
                          </div>

                          {/* Amount + Row Actions */}
                          <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end sm:justify-start shrink-0">
                            <p
                              className={cn(
                                "font-mono text-sm font-bold",
                                isInflow
                                  ? "text-[#007A38]"
                                  : isTransfer
                                    ? "text-slate-600"
                                    : "text-[#041335]"
                              )}
                            >
                              {isInflow
                                ? `+${formatINR(txn.amountPaise)}`
                                : isTransfer
                                  ? formatINR(txn.amountPaise)
                                  : `−${formatINR(txn.amountPaise)}`}
                            </p>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setSeedTxnForRule(txn);
                                  setMerchantModalOpen(true);
                                }}
                                title="Classify & remember merchant"
                                className="rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-[#007A38] hover:bg-emerald-50 cursor-pointer"
                              >
                                Teach
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(txn)}
                                aria-label={`Edit ${txn.merchant}`}
                                className="rounded-md p-1 text-slate-500 hover:bg-slate-100 cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingTxn(txn)}
                                aria-label={`Delete ${txn.merchant}`}
                                className="rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Explainable Risk Review Banner */}
                        {(isFlagged || isSuspicious) && (
                          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200/80 bg-white/90 px-3 py-2 text-xs">
                            <div className="flex items-start gap-2">
                              {isSuspicious ? (
                                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                              ) : (
                                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                              )}
                              <div>
                                <p className="font-semibold text-[#041335]">
                                  {isSuspicious
                                    ? "Marked Suspicious for Review"
                                    : `Review Recommended${txn.riskScore ? ` (Risk Indicator ${txn.riskScore}/100)` : ""}`}
                                </p>
                                <p className="text-[11px] text-slate-600">
                                  {txn.riskExplanation ??
                                    (txn.riskFactors ?? []).join(" · ")}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  void onReviewRisk(txn.id, "confirmed_safe")
                                }
                                className="h-7 text-[11px]"
                              >
                                <Check className="h-3 w-3 text-[#007A38]" />
                                Confirm Mine
                              </Button>
                              {!isSuspicious && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() =>
                                    void onReviewRisk(
                                      txn.id,
                                      "marked_suspicious"
                                    )
                                  }
                                  className="h-7 text-[11px] text-red-700 border-red-200 hover:bg-red-50"
                                >
                                  Mark Suspicious
                                </Button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  void onReviewRisk(txn.id, "dismissed")
                                }
                                title="Dismiss alert"
                                className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}

                {/* Pagination Controls */}
                {totalPages > 1 && (
                  <div className="flex items-center justify-between border-t border-slate-100 pt-4 text-xs">
                    <span className="text-slate-500">
                      Page {safePage} of {totalPages}
                    </span>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={safePage <= 1}
                        onClick={() =>
                          setCurrentPage((p) => Math.max(1, p - 1))
                        }
                      >
                        Previous
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={safePage >= totalPages}
                        onClick={() =>
                          setCurrentPage((p) => Math.min(totalPages, p + 1))
                        }
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>

      {/* Modals */}
      <AddTransactionModal
        open={addTxnOpen}
        onOpenChange={setAddTxnOpen}
        ledger={ledger}
        onSubmitTransaction={(input) => void onAddTransaction(input)}
      />

      <SalaryBudgetEditorModal
        open={budgetEditorOpen}
        onOpenChange={setBudgetEditorOpen}
        ledger={ledger}
        onSave={(update) => void onUpdateSalaryAndBudget(update)}
      />

      <ImportStatementWizardModal
        open={importWizardOpen}
        onOpenChange={setImportWizardOpen}
        initialMode={importInitialMode}
        workspaceScope={workspaceMode}
        ledger={ledger}
        getAuthToken={getAuthToken}
        onCommitImport={onImportBatch}
        onSaveMerchantRule={onSaveMerchantRule}
      />

      <MerchantMemoryModal
        open={merchantModalOpen}
        onOpenChange={setMerchantModalOpen}
        seedTransaction={seedTxnForRule}
        merchantRules={ledger.merchantRules ?? []}
        onSaveTransactionCategoryOnly={(id, det, purp) =>
          onEditTransaction(id, {
            detailedCategory: det,
            spendingPurpose: purp,
          })
        }
        onSaveMerchantRule={onSaveMerchantRule}
        onDeleteMerchantRule={onDeleteMerchantRule}
      />

      {/* Edit Transaction Dialog */}
      <Dialog
        open={Boolean(editingTxn)}
        onOpenChange={(o) => !o && setEditingTxn(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Transaction</DialogTitle>
            <DialogDescription>
              Update merchant, date, amount, or spending classification.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-3 mt-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#041335]">
                Merchant
              </label>
              <Input
                value={editMerchant}
                onChange={(e) => setEditMerchant(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#041335]">
                Description
              </label>
              <Input
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#041335]">
                  Date
                </label>
                <Input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#041335]">
                  Amount (₹)
                </label>
                <Input
                  type="number"
                  min={0.01}
                  step="0.01"
                  value={editAmountStr}
                  onChange={(e) => setEditAmountStr(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#041335]">
                  Category
                </label>
                <SelectNative
                  value={editCategory}
                  onChange={(e) =>
                    setEditCategory(
                      e.target.value as DetailedTransactionCategory
                    )
                  }
                >
                  {Object.entries(DETAILED_CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </SelectNative>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#041335]">
                  Spending Purpose
                </label>
                <SelectNative
                  value={editPurpose}
                  onChange={(e) =>
                    setEditPurpose(e.target.value as SpendingPurpose)
                  }
                >
                  {Object.entries(SPENDING_PURPOSE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </SelectNative>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingTxn(null)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="default">
                Save Changes
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deletingTxn)}
        onOpenChange={(o) => !o && setDeletingTxn(null)}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete Transaction?</DialogTitle>
            <DialogDescription>
              Remove{" "}
              <strong className="text-[#041335]">
                {deletingTxn?.merchant}
              </strong>{" "}
              ({deletingTxn ? formatINR(deletingTxn.amountPaise) : ""}) from your
              ledger? Live account balances will be reconciled automatically if
              applicable.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeletingTxn(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="default"
              onClick={() => void handleConfirmDelete()}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              Delete Permanently
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
