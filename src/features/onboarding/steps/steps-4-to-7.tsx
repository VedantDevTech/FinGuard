"use client";

import React, { useMemo } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  FileSpreadsheet,
  Info,
  Pencil,
  PiggyBank,
  Plus,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, SelectNative } from "@/components/ui/input";
import {
  OBLIGATION_CATEGORY_LABELS,
  SAVINGS_GOAL_CATEGORY_LABELS,
} from "@/features/finance/constants";
import { formatINR, rupeesToPaise } from "@/features/finance/currency";
import { calculateSafeToSpend } from "@/features/finance/engine/safe-to-spend";
import { compileOnboardingDraftToLedger } from "@/features/persistence/firestore-ledger-service";
import type {
  OnboardingCreditCardDraft,
  OnboardingDraft,
  OnboardingExpenseDraft,
  OnboardingGoalDraft,
  OnboardingLoanDraft,
} from "@/features/persistence/schemas";
import { cn } from "@/lib/utils";
import {
  EXPENSE_PRESET_TEMPLATES,
  getDefaultDueDateIso,
  getOneYearTargetIso,
} from "../default-draft";

interface StepProps {
  draft: OnboardingDraft;
  onChange: (updater: (prev: OnboardingDraft) => OnboardingDraft) => void;
}

export function Step4MonthlyExpenses({ draft, onChange }: StepProps) {
  const defaultAccountId =
    draft.accounts.find((a) => a.isPrimarySalary)?.id ??
    draft.accounts[0]?.id ??
    "acc-primary-1";

  const addPresetExpense = (
    template: (typeof EXPENSE_PRESET_TEMPLATES)[number]
  ) => {
    const newExp: OnboardingExpenseDraft = {
      id: `exp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      title: template.title,
      category: template.category,
      amountRupees: 0,
      dueDateIso: getDefaultDueDateIso(template.defaultDay),
      recurrence: "monthly",
      paymentAccountId: defaultAccountId,
      isPaidThisCycle: false,
    };
    onChange((p) => ({ ...p, expenses: [...p.expenses, newExp] }));
  };

  const updateExpense = (
    id: string,
    patch: Partial<OnboardingExpenseDraft>
  ) => {
    onChange((p) => ({
      ...p,
      expenses: p.expenses.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    }));
  };

  const removeExpense = (id: string) => {
    onChange((p) => ({
      ...p,
      expenses: p.expenses.filter((e) => e.id !== id),
    }));
  };

  const unpaidExpensesPaise = rupeesToPaise(
    draft.expenses
      .filter((e) => !e.isPaidThisCycle)
      .reduce((s, e) => s + (e.amountRupees || 0), 0)
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-[#041335]">
          Monthly Essential Expenses
        </h2>
        <p className="mt-1 text-sm text-[#64748B]">
          Click any category below to add bills and recurring commitments. Note:
          credit card dues and loan EMIs are added in Step 5 so they are never
          counted twice.
        </p>
      </div>

      {/* 12 Category Quick-Add Chips */}
      <div className="flex flex-wrap gap-2">
        {EXPENSE_PRESET_TEMPLATES.map((tpl) => (
          <button
            key={tpl.category}
            type="button"
            onClick={() => addPresetExpense(tpl)}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-[#F7F9FC] px-3 py-1.5 text-xs font-medium text-[#041335] transition-colors hover:border-[#007A38] hover:bg-white cursor-pointer"
          >
            <Plus className="h-3 w-3 text-[#007A38]" />
            <span>{tpl.title}</span>
          </button>
        ))}
      </div>

      {draft.expenses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-[#F7F9FC]/60 p-8 text-center text-xs text-[#64748B]">
          No monthly expenses added yet. Select categories above (such as House
          Rent, Electricity, or Groceries) or continue to the next step.
        </div>
      ) : (
        <div className="space-y-3">
          {draft.expenses.map((exp) => (
            <div
              key={exp.id}
              className="rounded-xl border border-slate-200/90 bg-white p-4 space-y-3"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
                <div className="sm:col-span-4">
                  <label className="mb-1 block text-[11px] font-medium text-[#64748B]">
                    Expense Name ({OBLIGATION_CATEGORY_LABELS[exp.category]})
                  </label>
                  <Input
                    value={exp.title}
                    onChange={(e) =>
                      updateExpense(exp.id, { title: e.target.value })
                    }
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="mb-1 block text-[11px] font-medium text-[#64748B]">
                    Amount (₹)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    step={100}
                    value={exp.amountRupees || ""}
                    placeholder="0"
                    onChange={(e) =>
                      updateExpense(exp.id, {
                        amountRupees: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="font-mono-tabular"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="mb-1 block text-[11px] font-medium text-[#64748B]">
                    Due Date
                  </label>
                  <Input
                    type="date"
                    value={exp.dueDateIso}
                    onChange={(e) =>
                      updateExpense(exp.id, { dueDateIso: e.target.value })
                    }
                  />
                </div>

                <div className="sm:col-span-2 flex items-center justify-between sm:justify-end gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      updateExpense(exp.id, {
                        isPaidThisCycle: !exp.isPaidThisCycle,
                      })
                    }
                    className={cn(
                      "rounded-lg px-2.5 py-2 text-xs font-medium cursor-pointer",
                      exp.isPaidThisCycle
                        ? "bg-[#00B44C]/15 text-[#007A38]"
                        : "bg-amber-50 text-amber-900"
                    )}
                  >
                    {exp.isPaidThisCycle ? "Paid" : "Unpaid"}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeExpense(exp.id)}
                    aria-label="Remove expense"
                    className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-1">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-[#64748B] shrink-0">
                    Recurrence:
                  </span>
                  <SelectNative
                    value={exp.recurrence}
                    onChange={(e) =>
                      updateExpense(exp.id, {
                        recurrence: e.target
                          .value as OnboardingExpenseDraft["recurrence"],
                      })
                    }
                    className="h-8 text-xs"
                  >
                    <option value="monthly">Monthly</option>
                    <option value="quarterly">Quarterly</option>
                    <option value="yearly">Yearly</option>
                    <option value="one_time">One-time</option>
                  </SelectNative>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-[#64748B] shrink-0">
                    Pay from:
                  </span>
                  <SelectNative
                    value={exp.paymentAccountId}
                    onChange={(e) =>
                      updateExpense(exp.id, {
                        paymentAccountId: e.target.value,
                      })
                    }
                    className="h-8 text-xs"
                  >
                    {draft.accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.bankName} ({a.nickname})
                      </option>
                    ))}
                  </SelectNative>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between rounded-xl bg-[#F7F9FC] px-4 py-3.5 text-xs">
        <span className="font-medium text-[#041335]">
          Unpaid Essential Expenses to Reserve
        </span>
        <span className="font-mono-tabular text-base font-semibold text-[#041335]">
          {formatINR(unpaidExpensesPaise)}
        </span>
      </div>
    </div>
  );
}

export function Step5CardsAndLoans({ draft, onChange }: StepProps) {
  const addCreditCard = () => {
    const cc: OnboardingCreditCardDraft = {
      id: `cc-${Date.now().toString(36)}`,
      issuerName: "HDFC Bank",
      cardName: "Credit Card",
      network: "Visa",
      lastFourDigits: "0000",
      creditLimitRupees: 100_000,
      outstandingBalanceRupees: 0,
      minimumDueRupees: 0,
      statementDay: 12,
      dueDateIso: getDefaultDueDateIso(25),
    };
    onChange((p) => ({ ...p, creditCards: [...p.creditCards, cc] }));
  };

  const updateCard = (
    id: string,
    patch: Partial<OnboardingCreditCardDraft>
  ) => {
    onChange((p) => ({
      ...p,
      creditCards: p.creditCards.map((c) =>
        c.id === id ? { ...c, ...patch } : c
      ),
    }));
  };

  const addLoan = () => {
    const ln: OnboardingLoanDraft = {
      id: `loan-${Date.now().toString(36)}`,
      loanType: "Personal Loan",
      lenderName: "HDFC Bank",
      outstandingPrincipalRupees: 0,
      monthlyEmiRupees: 0,
      interestRatePercent: 10.5,
      remainingTenureMonths: 24,
      nextDueDateIso: getDefaultDueDateIso(5),
    };
    onChange((p) => ({ ...p, loans: [...p.loans, ln] }));
  };

  const updateLoan = (id: string, patch: Partial<OnboardingLoanDraft>) => {
    onChange((p) => ({
      ...p,
      loans: p.loans.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    }));
  };

  return (
    <div className="space-y-7">
      <div>
        <h2 className="text-xl font-semibold text-[#041335]">
          Credit Cards, Loans &amp; EMIs
        </h2>
        <p className="mt-1 text-sm text-[#64748B]">
          Unused credit limits are excluded from available cash. Card dues and
          loan EMIs entered here are automatically linked and never double
          counted against Step 4 expenses.
        </p>
      </div>

      {/* Credit Cards Sub-section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-[#041335]">
            <CreditCard className="h-4 w-4 text-[#007A38]" />
            <span>Credit Cards</span>
          </h3>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={addCreditCard}
          >
            <Plus className="h-3.5 w-3.5 text-[#007A38]" />
            <span>Add Credit Card</span>
          </Button>
        </div>

        {draft.creditCards.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 p-4 text-xs text-[#64748B]">
            No credit cards added.
          </p>
        ) : (
          draft.creditCards.map((cc) => (
            <div
              key={cc.id}
              className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#041335]">
                  {cc.issuerName} · •••• {cc.lastFourDigits}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChange((p) => ({
                      ...p,
                      creditCards: p.creditCards.filter((c) => c.id !== cc.id),
                    }))
                  }
                  className="text-slate-400 hover:text-red-600 cursor-pointer"
                  aria-label="Remove credit card"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-[11px] text-[#64748B]">
                    Card Issuer
                  </label>
                  <Input
                    value={cc.issuerName}
                    onChange={(e) =>
                      updateCard(cc.id, { issuerName: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-[#64748B]">
                    Card Nickname
                  </label>
                  <Input
                    value={cc.cardName}
                    onChange={(e) =>
                      updateCard(cc.id, { cardName: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-[#64748B]">
                    Last 4 Digits Only
                  </label>
                  <Input
                    maxLength={4}
                    value={cc.lastFourDigits}
                    onChange={(e) =>
                      updateCard(cc.id, {
                        lastFourDigits: e.target.value
                          .replace(/\D/g, "")
                          .slice(0, 4),
                      })
                    }
                    className="font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-[#64748B]">
                    Credit Limit (₹)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={cc.creditLimitRupees || ""}
                    onChange={(e) =>
                      updateCard(cc.id, {
                        creditLimitRupees: Math.max(
                          0,
                          Number(e.target.value) || 0
                        ),
                      })
                    }
                    className="font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-[#64748B]">
                    Current Outstanding Due (₹)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={cc.outstandingBalanceRupees || ""}
                    onChange={(e) =>
                      updateCard(cc.id, {
                        outstandingBalanceRupees: Math.max(
                          0,
                          Number(e.target.value) || 0
                        ),
                      })
                    }
                    className="font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-[#64748B]">
                    Minimum Due (₹)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={cc.minimumDueRupees || ""}
                    onChange={(e) =>
                      updateCard(cc.id, {
                        minimumDueRupees: Math.max(
                          0,
                          Number(e.target.value) || 0
                        ),
                      })
                    }
                    className="font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-[#64748B]">
                    Statement Day (1–28)
                  </label>
                  <Input
                    type="number"
                    min={1}
                    max={28}
                    value={cc.statementDay}
                    onChange={(e) =>
                      updateCard(cc.id, {
                        statementDay: Math.min(
                          28,
                          Math.max(1, Number(e.target.value) || 1)
                        ),
                      })
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-[#64748B]">
                    Payment Due Date
                  </label>
                  <Input
                    type="date"
                    value={cc.dueDateIso}
                    onChange={(e) =>
                      updateCard(cc.id, { dueDateIso: e.target.value })
                    }
                  />
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Loans Sub-section */}
      <div className="space-y-3 border-t border-slate-100 pt-6">
        <div className="flex items-center justify-between">
          <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-[#041335]">
            <FileSpreadsheet className="h-4 w-4 text-[#007A38]" />
            <span>Loans &amp; Monthly EMIs</span>
          </h3>
          <Button type="button" variant="outline" size="sm" onClick={addLoan}>
            <Plus className="h-3.5 w-3.5 text-[#007A38]" />
            <span>Add Loan</span>
          </Button>
        </div>

        {draft.loans.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 p-4 text-xs text-[#64748B]">
            No active loans added.
          </p>
        ) : (
          draft.loans.map((ln) => (
            <div
              key={ln.id}
              className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#041335]">
                  {ln.lenderName} · {ln.loanType}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChange((p) => ({
                      ...p,
                      loans: p.loans.filter((l) => l.id !== ln.id),
                    }))
                  }
                  className="text-slate-400 hover:text-red-600 cursor-pointer"
                  aria-label="Remove loan"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-[11px] text-[#64748B]">
                    Loan Type
                  </label>
                  <SelectNative
                    value={ln.loanType}
                    onChange={(e) =>
                      updateLoan(ln.id, { loanType: e.target.value })
                    }
                  >
                    <option value="Home Loan">Home Loan</option>
                    <option value="Vehicle Loan">Vehicle Loan</option>
                    <option value="Education Loan">Education Loan</option>
                    <option value="Personal Loan">Personal Loan</option>
                    <option value="Business Loan">Business Loan</option>
                  </SelectNative>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-[#64748B]">
                    Lender Name
                  </label>
                  <Input
                    value={ln.lenderName}
                    onChange={(e) =>
                      updateLoan(ln.id, { lenderName: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-[#64748B]">
                    Outstanding Principal (₹)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={ln.outstandingPrincipalRupees || ""}
                    onChange={(e) =>
                      updateLoan(ln.id, {
                        outstandingPrincipalRupees: Math.max(
                          0,
                          Number(e.target.value) || 0
                        ),
                      })
                    }
                    className="font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-[#64748B]">
                    Monthly EMI (₹)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={ln.monthlyEmiRupees || ""}
                    onChange={(e) =>
                      updateLoan(ln.id, {
                        monthlyEmiRupees: Math.max(
                          0,
                          Number(e.target.value) || 0
                        ),
                      })
                    }
                    className="font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-[#64748B]">
                    Interest Rate (% p.a.)
                  </label>
                  <Input
                    type="number"
                    step="0.1"
                    min={0}
                    value={ln.interestRatePercent}
                    onChange={(e) =>
                      updateLoan(ln.id, {
                        interestRatePercent: Math.max(
                          0,
                          Number(e.target.value) || 0
                        ),
                      })
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-[#64748B]">
                    Remaining Tenure (Months)
                  </label>
                  <Input
                    type="number"
                    min={1}
                    value={ln.remainingTenureMonths}
                    onChange={(e) =>
                      updateLoan(ln.id, {
                        remainingTenureMonths: Math.max(
                          1,
                          Number(e.target.value) || 1
                        ),
                      })
                    }
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] text-[#64748B]">
                    Next EMI Due Date
                  </label>
                  <Input
                    type="date"
                    value={ln.nextDueDateIso}
                    onChange={(e) =>
                      updateLoan(ln.id, { nextDueDateIso: e.target.value })
                    }
                  />
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function Step6SavingsAndGoals({ draft, onChange }: StepProps) {
  const addGoal = (category: OnboardingGoalDraft["category"]) => {
    const goal: OnboardingGoalDraft = {
      id: `goal-${Date.now().toString(36)}`,
      title: SAVINGS_GOAL_CATEGORY_LABELS[category],
      category,
      targetAmountRupees: 100_000,
      existingSavingsRupees: 0,
      monthlyContributionRupees: 0,
      targetDateIso: getOneYearTargetIso(),
    };
    onChange((p) => ({ ...p, goals: [...p.goals, goal] }));
  };

  const updateGoal = (id: string, patch: Partial<OnboardingGoalDraft>) => {
    onChange((p) => ({
      ...p,
      goals: p.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)),
    }));
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-[#041335]">
          Savings Target &amp; Financial Goals
        </h2>
        <p className="mt-1 text-sm text-[#64748B]">
          Create virtual savings reservations so your goals are protected before
          discretionary spending occurs. FinGuard never blocks or locks real bank
          funds.
        </p>
      </div>

      <div className="max-w-sm">
        <label className="mb-1.5 block text-xs font-semibold text-[#041335]">
          Overall Monthly Savings Target (₹/month)
        </label>
        <Input
          type="number"
          min={0}
          step={500}
          value={draft.monthlySavingsTargetRupees || ""}
          placeholder="e.g., 10000"
          onChange={(e) =>
            onChange((p) => ({
              ...p,
              monthlySavingsTargetRupees: Math.max(
                0,
                Number(e.target.value) || 0
              ),
            }))
          }
          className="font-mono-tabular"
        />
      </div>

      <div className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
          Add Goal Buckets
        </p>
        <div className="flex flex-wrap gap-2">
          {(
            [
              "emergency_fund",
              "travel",
              "education",
              "vehicle",
              "home_purchase",
              "custom",
            ] as const
          ).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => addGoal(cat)}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-[#F7F9FC] px-3 py-1.5 text-xs font-medium text-[#041335] hover:border-[#007A38] hover:bg-white cursor-pointer"
            >
              <PiggyBank className="h-3.5 w-3.5 text-[#007A38]" />
              <span>+ {SAVINGS_GOAL_CATEGORY_LABELS[cat]}</span>
            </button>
          ))}
        </div>
      </div>

      {draft.goals.length > 0 && (
        <div className="space-y-3">
          {draft.goals.map((g) => (
            <div
              key={g.id}
              className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <Badge variant="emerald">
                  {SAVINGS_GOAL_CATEGORY_LABELS[g.category]}
                </Badge>
                <button
                  type="button"
                  onClick={() =>
                    onChange((p) => ({
                      ...p,
                      goals: p.goals.filter((item) => item.id !== g.id),
                    }))
                  }
                  className="text-slate-400 hover:text-red-600 cursor-pointer"
                  aria-label="Remove goal"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="sm:col-span-2 lg:col-span-1">
                  <label className="mb-1 block text-[11px] text-[#64748B]">
                    Goal Name
                  </label>
                  <Input
                    value={g.title}
                    onChange={(e) =>
                      updateGoal(g.id, { title: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-[#64748B]">
                    Target Amount (₹)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={g.targetAmountRupees || ""}
                    onChange={(e) =>
                      updateGoal(g.id, {
                        targetAmountRupees: Math.max(
                          0,
                          Number(e.target.value) || 0
                        ),
                      })
                    }
                    className="font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-[#64748B]">
                    Existing Savings Allocated (₹)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={g.existingSavingsRupees || ""}
                    onChange={(e) =>
                      updateGoal(g.id, {
                        existingSavingsRupees: Math.max(
                          0,
                          Number(e.target.value) || 0
                        ),
                      })
                    }
                    className="font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-[#64748B]">
                    Monthly Contribution (₹)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={g.monthlyContributionRupees || ""}
                    onChange={(e) =>
                      updateGoal(g.id, {
                        monthlyContributionRupees: Math.max(
                          0,
                          Number(e.target.value) || 0
                        ),
                      })
                    }
                    className="font-mono-tabular"
                  />
                </div>
              </div>

              <div className="max-w-xs">
                <label className="mb-1 block text-[11px] text-[#64748B]">
                  Target Completion Date
                </label>
                <Input
                  type="date"
                  value={g.targetDateIso}
                  onChange={(e) =>
                    updateGoal(g.id, { targetDateIso: e.target.value })
                  }
                />
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-start gap-2 rounded-xl bg-[#F7F9FC] p-3.5 text-xs text-[#64748B]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#007A38]" />
        <span>
          Virtual reservations deduct your goal targets from Safe-to-Spend for
          planning clarity—your money stays completely liquid in your bank
          accounts.
        </span>
      </div>
    </div>
  );
}

export function Step7FinancialSummary({
  draft,
  onJumpToStep,
}: {
  draft: OnboardingDraft;
  onJumpToStep: (step: number) => void;
}) {
  const { compiledLedger, breakdown, upcomingEmiPaise, essentialExclEmiPaise } =
    useMemo(() => {
      // Normalize blank last-4 digits to "0000" safely for live preview before strict submit check
      const normalizedDraft: OnboardingDraft = {
        ...draft,
        displayName: draft.displayName.trim() || "Account Holder",
        accounts: draft.accounts.map((a) => ({
          ...a,
          bankName: a.bankName.trim() || "Bank",
          nickname: a.nickname.trim() || "Account",
          lastFourDigits: /^\d{4}$/.test(a.lastFourDigits)
            ? a.lastFourDigits
            : "0000",
        })),
        creditCards: draft.creditCards.map((c) => ({
          ...c,
          issuerName: c.issuerName.trim() || "Issuer",
          cardName: c.cardName.trim() || "Card",
          lastFourDigits: /^\d{4}$/.test(c.lastFourDigits)
            ? c.lastFourDigits
            : "0000",
        })),
      };

      const ledger = compileOnboardingDraftToLedger(normalizedDraft);
      const safe = calculateSafeToSpend(ledger);
      const emiSum = ledger.obligations
        .filter((o) => o.category === "loan_emi")
        .reduce((s, o) => s + Math.max(0, o.allocatedPaise - o.paidPaise), 0);
      const nonEmiBills = Math.max(
        0,
        safe.remainingUnpaidObligationsPaise -
          emiSum -
          safe.coveredCreditCardDuesPaise
      );

      return {
        compiledLedger: ledger,
        breakdown: safe,
        upcomingEmiPaise: emiSum,
        essentialExclEmiPaise: nonEmiBills,
      };
    }, [draft]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-[#041335]">
          Your Personalized Financial Summary
        </h2>
        <p className="mt-1 text-sm text-[#64748B]">
          Review your complete Safe-to-Spend posture before launching your
          dashboard. Click Edit beside any category to fine-tune values.
        </p>
      </div>

      {/* Hero Safe-to-Spend Result */}
      <div
        className={cn(
          "rounded-2xl border p-6",
          breakdown.isShortfall
            ? "border-red-200 bg-red-50/70"
            : "border-[#00B44C]/35 bg-[#00B44C]/[0.06]"
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#041335]">
            Calculated Safe-to-Spend Balance
          </span>
          {breakdown.isShortfall ? (
            <Badge variant="red">
              <AlertTriangle className="h-3 w-3" />
              Projected Shortfall: {formatINR(breakdown.shortfallAmountPaise)}
            </Badge>
          ) : (
            <Badge variant="emerald">
              <CheckCircle2 className="h-3 w-3" />
              Ready for Dashboard
            </Badge>
          )}
        </div>

        <p
          data-testid="onboarding-summary-safe-to-spend"
          className={cn(
            "mt-3 font-mono-tabular text-4xl font-bold tracking-tight",
            breakdown.isShortfall ? "text-red-700" : "text-[#007A38]"
          )}
        >
          {formatINR(breakdown.safeToSpendPaise)}
        </p>

        <p className="mt-2 text-xs text-[#334155]">
          {breakdown.isShortfall
            ? `Your unpaid obligations, credit dues, and savings reservations exceed current liquid balances by ${formatINR(breakdown.shortfallAmountPaise)}.`
            : `Daily spending allowance: ${formatINR(breakdown.dailySpendingAllowancePaise, { paiseDisplay: "never" })}/day across ${breakdown.daysUntilNextSalary} days until your next salary (${compiledLedger.config.nextSalaryDateIso}).`}
        </p>
      </div>

      {/* Editable Summary Breakdown Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <SummaryMetricRow
          label="Combined bank balance"
          value={formatINR(breakdown.combinedBankBalancePaise)}
          sublabel={`${draft.accounts.length} bank account(s)`}
          onEdit={() => onJumpToStep(3)}
        />
        <SummaryMetricRow
          label="Monthly income"
          value={formatINR(compiledLedger.config.monthlyNetSalaryPaise)}
          sublabel={`Next inflow ${compiledLedger.config.nextSalaryDateIso}`}
          onEdit={() => onJumpToStep(2)}
        />
        <SummaryMetricRow
          label="Essential expenses (unpaid)"
          value={formatINR(essentialExclEmiPaise)}
          sublabel={`${draft.expenses.length} recurring item(s)`}
          onEdit={() => onJumpToStep(4)}
        />
        <SummaryMetricRow
          label="Credit card commitments"
          value={formatINR(breakdown.totalCreditCardOutstandingPaise)}
          sublabel={`${draft.creditCards.length} card(s) tracked`}
          onEdit={() => onJumpToStep(5)}
        />
        <SummaryMetricRow
          label="Upcoming loan EMIs"
          value={formatINR(upcomingEmiPaise)}
          sublabel={`${draft.loans.length} loan(s) tracked`}
          onEdit={() => onJumpToStep(5)}
        />
        <SummaryMetricRow
          label="Protected savings (virtual)"
          value={formatINR(breakdown.protectedSavingsPaise)}
          sublabel={`+${formatINR(breakdown.remainingSavingsReservationPaise)}/mo goal`}
          onEdit={() => onJumpToStep(6)}
        />
      </div>
    </div>
  );
}

function SummaryMetricRow({
  label,
  value,
  sublabel,
  onEdit,
}: {
  label: string;
  value: string;
  sublabel: string;
  onEdit: () => void;
}) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-slate-200/90 bg-white px-4 py-3.5">
      <div>
        <p className="text-xs font-medium text-[#64748B]">{label}</p>
        <p className="mt-0.5 font-mono-tabular text-base font-semibold text-[#041335]">
          {value}
        </p>
        <p className="text-[11px] text-[#64748B]">{sublabel}</p>
      </div>
      <button
        type="button"
        onClick={onEdit}
        className="inline-flex items-center gap-1 rounded-lg bg-[#F7F9FC] px-2.5 py-1.5 text-xs font-medium text-[#041335] hover:bg-slate-200/70 cursor-pointer"
      >
        <Pencil className="h-3 w-3 text-[#007A38]" />
        <span>Edit</span>
      </button>
    </div>
  );
}
