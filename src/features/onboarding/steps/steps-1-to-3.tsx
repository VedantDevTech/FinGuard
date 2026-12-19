"use client";

import React from "react";
import { Building2, Info, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, SelectNative } from "@/components/ui/input";
import { formatINR, rupeesToPaise } from "@/features/finance/currency";
import type {
  OnboardingAccountDraft,
  OnboardingDraft,
} from "@/features/persistence/schemas";
import { cn } from "@/lib/utils";
import {
  COMMON_INDIAN_BANKS,
  FINANCIAL_PRIORITY_OPTIONS,
} from "../default-draft";

interface StepProps {
  draft: OnboardingDraft;
  onChange: (updater: (prev: OnboardingDraft) => OnboardingDraft) => void;
}

export function Step1AboutYou({ draft, onChange }: StepProps) {
  const togglePriority = (id: string) => {
    onChange((prev) => {
      const exists = prev.financialPriorities.includes(id);
      return {
        ...prev,
        financialPriorities: exists
          ? prev.financialPriorities.filter((p) => p !== id)
          : [...prev.financialPriorities, id],
      };
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-[#041335]">
          Tell us about yourself
        </h2>
        <p className="mt-1 text-sm text-[#64748B]">
          Personalize how FinGuard structures your monthly income cycles and
          priorities.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#041335]">
            Full Name
          </label>
          <Input
            value={draft.displayName}
            onChange={(e) =>
              onChange((p) => ({ ...p, displayName: e.target.value }))
            }
            placeholder="Your full name"
            required
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#041335]">
            City (Optional)
          </label>
          <Input
            value={draft.city}
            onChange={(e) => onChange((p) => ({ ...p, city: e.target.value }))}
            placeholder="e.g., Pune, Mumbai, Bengaluru"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#041335]">
            Occupation
          </label>
          <Input
            value={draft.occupation}
            onChange={(e) =>
              onChange((p) => ({ ...p, occupation: e.target.value }))
            }
            placeholder="e.g., Software Engineer, Designer, Student"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#041335]">
            Employment Type
          </label>
          <SelectNative
            value={draft.employmentType}
            onChange={(e) =>
              onChange((p) => ({
                ...p,
                employmentType: e.target
                  .value as OnboardingDraft["employmentType"],
              }))
            }
          >
            <option value="salaried">Salaried Professional</option>
            <option value="freelancer">Freelancer / Independent Consultant</option>
            <option value="business_owner">Business Owner</option>
            <option value="student">Student</option>
          </SelectNative>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#041335]">
            Preferred Language
          </label>
          <SelectNative
            value={draft.preferredLanguage}
            onChange={(e) =>
              onChange((p) => ({
                ...p,
                preferredLanguage: e.target
                  .value as OnboardingDraft["preferredLanguage"],
              }))
            }
          >
            <option value="en">English</option>
            <option value="hi">हिन्दी (Hindi)</option>
            <option value="mr">मराठी (Marathi)</option>
          </SelectNative>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#041335]">
            Primary Currency
          </label>
          <Input value="INR (₹) — Indian Rupee" disabled />
        </div>
      </div>

      <div>
        <label className="mb-2 block text-xs font-semibold text-[#041335]">
          Your Financial Priorities
        </label>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {FINANCIAL_PRIORITY_OPTIONS.map((opt) => {
            const active = draft.financialPriorities.includes(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => togglePriority(opt.id)}
                className={cn(
                  "flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-colors cursor-pointer",
                  active
                    ? "border-[#007A38] bg-[#00B44C]/[0.07] text-[#041335]"
                    : "border-slate-200 bg-white text-[#64748B] hover:bg-[#F7F9FC]"
                )}
              >
                <span>{opt.label}</span>
                <span
                  className={cn(
                    "h-2.5 w-2.5 rounded-full",
                    active ? "bg-[#00B44C]" : "bg-slate-200"
                  )}
                />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function Step2Income({ draft, onChange }: StepProps) {
  const totalMonthlyPaise = rupeesToPaise(
    (draft.monthlySalaryRupees || 0) +
      (draft.additionalMonthlyIncomeRupees || 0)
  );

  const primaryIncomeLabel =
    draft.employmentType === "student"
      ? "Monthly Stipend / Allowance (₹)"
      : draft.employmentType === "business_owner"
        ? "Monthly Owner Draw / Primary Income (₹)"
        : draft.employmentType === "freelancer"
          ? "Expected Base Monthly Retainer / Income (₹)"
          : "Monthly Net Salary (Take-home ₹)";

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-[#041335]">
          Income &amp; Payday Schedule
        </h2>
        <p className="mt-1 text-sm text-[#64748B]">
          Used to pace your daily spending allowance until your next expected
          inflow.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#041335]">
            {primaryIncomeLabel}
          </label>
          <Input
            type="number"
            min={0}
            step={500}
            value={draft.monthlySalaryRupees || ""}
            placeholder="e.g., 100000"
            onChange={(e) =>
              onChange((p) => ({
                ...p,
                monthlySalaryRupees: Math.max(0, Number(e.target.value) || 0),
              }))
            }
          />
          <p className="mt-1 font-mono-tabular text-[11px] text-[#007A38]">
            {formatINR(rupeesToPaise(draft.monthlySalaryRupees || 0))} / month
          </p>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#041335]">
            Typical Credit Day of Month (1–28)
          </label>
          <Input
            type="number"
            min={1}
            max={28}
            value={draft.salaryCreditDay}
            onChange={(e) =>
              onChange((p) => ({
                ...p,
                salaryCreditDay: Math.min(
                  28,
                  Math.max(1, Number(e.target.value) || 1)
                ),
              }))
            }
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#041335]">
            Expected Next Salary / Inflow Date
          </label>
          <Input
            type="date"
            value={draft.expectedNextSalaryDateIso}
            onChange={(e) =>
              onChange((p) => ({
                ...p,
                expectedNextSalaryDateIso: e.target.value,
              }))
            }
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#041335]">
            Additional / Freelance / Business Income (₹/mo)
          </label>
          <Input
            type="number"
            min={0}
            step={500}
            value={draft.additionalMonthlyIncomeRupees || ""}
            placeholder="0"
            onChange={(e) =>
              onChange((p) => ({
                ...p,
                additionalMonthlyIncomeRupees: Math.max(
                  0,
                  Number(e.target.value) || 0
                ),
              }))
            }
          />
        </div>
      </div>

      {draft.additionalMonthlyIncomeRupees > 0 && (
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#041335]">
            Additional Income Source Description
          </label>
          <Input
            value={draft.additionalIncomeLabel}
            onChange={(e) =>
              onChange((p) => ({ ...p, additionalIncomeLabel: e.target.value }))
            }
            placeholder="e.g., Design consulting, rental income, dividend"
          />
        </div>
      )}

      <div className="flex items-center justify-between rounded-xl bg-[#F7F9FC] px-4 py-3.5 text-xs">
        <span className="font-medium text-[#041335]">
          Total Expected Monthly Inflow
        </span>
        <span className="font-mono-tabular text-base font-semibold text-[#007A38]">
          {formatINR(totalMonthlyPaise)}
        </span>
      </div>
    </div>
  );
}

export function Step3BankAccounts({ draft, onChange }: StepProps) {
  const addAccount = () => {
    const newId = `acc-${Date.now().toString(36)}`;
    const nextAcc: OnboardingAccountDraft = {
      id: newId,
      bankName: "ICICI Bank",
      nickname: `Savings Account ${draft.accounts.length + 1}`,
      accountType: "savings",
      lastFourDigits: "0000",
      currentBalanceRupees: 0,
      protectedSavingsRupees: 0,
      isPrimarySalary: draft.accounts.length === 0,
      hasDebitCard: false,
      debitCardNetwork: "RuPay",
      debitCardLastFour: "",
    };
    onChange((p) => ({ ...p, accounts: [...p.accounts, nextAcc] }));
  };

  const updateAccount = (
    id: string,
    patch: Partial<OnboardingAccountDraft>
  ) => {
    onChange((p) => ({
      ...p,
      accounts: p.accounts.map((a) => {
        if (patch.isPrimarySalary) {
          return a.id === id
            ? { ...a, ...patch, isPrimarySalary: true }
            : { ...a, isPrimarySalary: false };
        }
        return a.id === id ? { ...a, ...patch } : a;
      }),
    }));
  };

  const removeAccount = (id: string) => {
    onChange((p) => {
      const remaining = p.accounts.filter((a) => a.id !== id);
      if (remaining.length > 0 && !remaining.some((a) => a.isPrimarySalary)) {
        remaining[0] = { ...remaining[0]!, isPrimarySalary: true };
      }
      return { ...p, accounts: remaining };
    });
  };

  const combinedBalancePaise = rupeesToPaise(
    draft.accounts.reduce((s, a) => s + (a.currentBalanceRupees || 0), 0)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-[#041335]">
            Bank Accounts &amp; Liquid Balances
          </h2>
          <p className="mt-1 text-sm text-[#64748B]">
            Add your salary and savings accounts. Enter only the last 4 digits—never
            full account numbers.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={addAccount}>
          <Plus className="h-3.5 w-3.5 text-[#007A38]" />
          <span>Add Account</span>
        </Button>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-[#F7F9FC] p-3.5 text-xs text-[#334155]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#007A38]" />
        <span>
          <strong>No Double Counting:</strong> Enter what is currently in each
          account today. FinGuard never adds your monthly salary a second time on
          top of your current balance.
        </span>
      </div>

      <div className="space-y-4">
        {draft.accounts.map((acc, index) => (
          <div
            key={acc.id}
            className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-[#007A38]" />
                <span className="text-sm font-semibold text-[#041335]">
                  Account #{index + 1}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#041335] cursor-pointer">
                  <input
                    type="radio"
                    name="primary-salary-account"
                    checked={acc.isPrimarySalary}
                    onChange={() =>
                      updateAccount(acc.id, { isPrimarySalary: true })
                    }
                    className="accent-[#007A38]"
                  />
                  <span>Primary Salary Account</span>
                </label>

                {draft.accounts.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeAccount(acc.id)}
                    aria-label="Remove account"
                    className="rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  Bank Name
                </label>
                <Input
                  list={`banks-list-${acc.id}`}
                  value={acc.bankName}
                  onChange={(e) =>
                    updateAccount(acc.id, { bankName: e.target.value })
                  }
                  placeholder="e.g., HDFC Bank"
                />
                <datalist id={`banks-list-${acc.id}`}>
                  {COMMON_INDIAN_BANKS.map((b) => (
                    <option key={b} value={b} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  Account Nickname
                </label>
                <Input
                  value={acc.nickname}
                  onChange={(e) =>
                    updateAccount(acc.id, { nickname: e.target.value })
                  }
                  placeholder="e.g., Salary Savings"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  Account Type
                </label>
                <SelectNative
                  value={acc.accountType}
                  onChange={(e) =>
                    updateAccount(acc.id, {
                      accountType: e.target
                        .value as OnboardingAccountDraft["accountType"],
                    })
                  }
                >
                  <option value="salary_savings">Salary Savings</option>
                  <option value="savings">Regular Savings</option>
                  <option value="current">Current Account</option>
                </SelectNative>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  Last 4 Digits Only
                </label>
                <Input
                  maxLength={4}
                  value={acc.lastFourDigits}
                  onChange={(e) =>
                    updateAccount(acc.id, {
                      lastFourDigits: e.target.value
                        .replace(/\D/g, "")
                        .slice(0, 4),
                    })
                  }
                  placeholder="4821"
                  className="font-mono-tabular"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  Current Balance (₹)
                </label>
                <Input
                  type="number"
                  min={0}
                  step={500}
                  value={acc.currentBalanceRupees || ""}
                  placeholder="0"
                  onChange={(e) =>
                    updateAccount(acc.id, {
                      currentBalanceRupees: Math.max(
                        0,
                        Number(e.target.value) || 0
                      ),
                    })
                  }
                  className="font-mono-tabular"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  Protected Reserve in Account (₹)
                </label>
                <Input
                  type="number"
                  min={0}
                  step={500}
                  value={acc.protectedSavingsRupees || ""}
                  placeholder="0"
                  onChange={(e) =>
                    updateAccount(acc.id, {
                      protectedSavingsRupees: Math.max(
                        0,
                        Number(e.target.value) || 0
                      ),
                    })
                  }
                  className="font-mono-tabular"
                />
              </div>
            </div>

            {/* Associated Debit Card Toggle */}
            <div className="pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
                <input
                  type="checkbox"
                  checked={acc.hasDebitCard}
                  onChange={(e) =>
                    updateAccount(acc.id, {
                      hasDebitCard: e.target.checked,
                      debitCardLastFour:
                        e.target.checked && !acc.debitCardLastFour
                          ? "0000"
                          : acc.debitCardLastFour,
                    })
                  }
                  className="rounded accent-[#007A38]"
                />
                <span>Track an associated Debit Card (last 4 digits only)</span>
              </label>

              {acc.hasDebitCard && (
                <div className="mt-3 grid grid-cols-2 gap-3 max-w-sm">
                  <SelectNative
                    value={acc.debitCardNetwork ?? "RuPay"}
                    onChange={(e) =>
                      updateAccount(acc.id, {
                        debitCardNetwork: e.target.value as
                          | "RuPay"
                          | "Visa"
                          | "Mastercard",
                      })
                    }
                  >
                    <option value="RuPay">RuPay</option>
                    <option value="Visa">Visa</option>
                    <option value="Mastercard">Mastercard</option>
                  </SelectNative>
                  <Input
                    maxLength={4}
                    value={acc.debitCardLastFour ?? ""}
                    onChange={(e) =>
                      updateAccount(acc.id, {
                        debitCardLastFour: e.target.value
                          .replace(/\D/g, "")
                          .slice(0, 4),
                      })
                    }
                    placeholder="Card last 4"
                    className="font-mono-tabular"
                  />
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between rounded-xl bg-[#F7F9FC] px-4 py-3.5 text-xs">
        <span className="font-medium text-[#041335]">
          Combined Bank Balance ({draft.accounts.length} account
          {draft.accounts.length === 1 ? "" : "s"})
        </span>
        <span className="font-mono-tabular text-base font-semibold text-[#041335]">
          {formatINR(combinedBalancePaise)}
        </span>
      </div>
    </div>
  );
}
