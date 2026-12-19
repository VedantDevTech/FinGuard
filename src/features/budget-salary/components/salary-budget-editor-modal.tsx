"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatINR, paiseToRupees } from "@/features/finance/currency";
import { applySalaryAndBudgetUpdate } from "@/features/finance/engine/ledger-mutations";
import { calculateSafeToSpend } from "@/features/finance/engine/safe-to-spend";
import {
  salaryBudgetUpdateSchema,
  type SalaryBudgetUpdateInput,
} from "@/features/finance/schemas";
import type { FinancialLedgerState } from "@/features/finance/types";

interface SalaryBudgetEditorModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ledger: FinancialLedgerState;
  onSave: (update: SalaryBudgetUpdateInput) => void;
}

export function SalaryBudgetEditorModal({
  open,
  onOpenChange,
  ledger,
  onSave,
}: SalaryBudgetEditorModalProps) {
  const [monthlySalary, setMonthlySalary] = useState("115000");
  const [salaryDay, setSalaryDay] = useState("1");
  const [nextSalaryDate, setNextSalaryDate] = useState("2027-01-01");
  const [protectedSavings, setProtectedSavings] = useState("50000");
  const [monthlyGoal, setMonthlyGoal] = useState("10000");
  const [cashTracking, setCashTracking] = useState(true);
  const [obligationDrafts, setObligationDrafts] = useState<
    {
      id: string;
      title: string;
      allocatedStr: string;
      paidStr: string;
      dueDateIso: string;
    }[]
  >([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMonthlySalary(String(paiseToRupees(ledger.config.monthlyNetSalaryPaise)));
    setSalaryDay(String(ledger.config.salaryCreditDay));
    setNextSalaryDate(ledger.config.nextSalaryDateIso);
    setProtectedSavings(String(paiseToRupees(ledger.config.protectedSavingsPaise)));
    setMonthlyGoal(String(paiseToRupees(ledger.config.monthlySavingsGoalPaise)));
    setCashTracking(ledger.config.cashTrackingEnabled);
    setObligationDrafts(
      ledger.obligations.map((ob) => ({
        id: ob.id,
        title: ob.title,
        allocatedStr: String(paiseToRupees(ob.allocatedPaise)),
        paidStr: String(paiseToRupees(ob.paidPaise)),
        dueDateIso: ob.dueDateIso,
      }))
    );
    setErrorMsg(null);
  }, [open, ledger]);

  const parsedPayload = useMemo(() => {
    const candidate: SalaryBudgetUpdateInput = {
      monthlyNetSalaryRupees: Number(monthlySalary) || 0,
      salaryCreditDay: Number(salaryDay) || 1,
      nextSalaryDateIso: nextSalaryDate,
      protectedSavingsRupees: Number(protectedSavings) || 0,
      monthlySavingsGoalRupees: Number(monthlyGoal) || 0,
      cashTrackingEnabled: cashTracking,
      obligations: obligationDrafts.map((d) => ({
        id: d.id,
        title: d.title,
        allocatedRupees: Number(d.allocatedStr) || 0,
        paidRupees: Number(d.paidStr) || 0,
        dueDateIso: d.dueDateIso,
      })),
    };
    return salaryBudgetUpdateSchema.safeParse(candidate);
  }, [
    cashTracking,
    monthlyGoal,
    monthlySalary,
    nextSalaryDate,
    obligationDrafts,
    protectedSavings,
    salaryDay,
  ]);

  const previewBreakdown = useMemo(() => {
    if (!parsedPayload.success) return null;
    const simulated = applySalaryAndBudgetUpdate(ledger, parsedPayload.data);
    return calculateSafeToSpend(simulated);
  }, [ledger, parsedPayload]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsedPayload.success) {
      setErrorMsg(
        parsedPayload.error.issues[0]?.message ?? "Invalid budget configuration"
      );
      return;
    }
    onSave(parsedPayload.data);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Salary, Savings Protection &amp; Budget Editor</DialogTitle>
          <DialogDescription>
            Adjust salary dates, protected savings locks, monthly goals, and essential obligation allocations.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-4 space-y-5">
          {/* Top-level Salary & Savings Controls */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Monthly Salary (₹)
              </label>
              <Input
                type="number"
                min="0"
                value={monthlySalary}
                onChange={(e) => setMonthlySalary(e.target.value)}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Protected Savings (₹)
              </label>
              <Input
                type="number"
                min="0"
                value={protectedSavings}
                onChange={(e) => setProtectedSavings(e.target.value)}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Monthly Goal (₹)
              </label>
              <Input
                type="number"
                min="0"
                value={monthlyGoal}
                onChange={(e) => setMonthlyGoal(e.target.value)}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Next Salary Date
              </label>
              <Input
                type="date"
                value={nextSalaryDate}
                onChange={(e) => setNextSalaryDate(e.target.value)}
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={cashTracking}
              onChange={(e) => setCashTracking(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
            />
            <span>
              <strong>Enable Cash Wallet Tracking:</strong> Treat ATM withdrawals as neutral cash-wallet transfers until spent in cash.
            </span>
          </label>

          {/* Essential Obligations Table */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Monthly Essential Obligations
              </h4>
              {previewBreakdown && (
                <span className="text-xs text-slate-600 tabular-nums">
                  Unpaid Total:{" "}
                  <strong>
                    {formatINR(previewBreakdown.remainingUnpaidObligationsPaise)}
                  </strong>
                </span>
              )}
            </div>

            <div className="max-h-60 overflow-y-auto space-y-2 rounded-lg border border-slate-200 p-2.5 bg-slate-50/40">
              {obligationDrafts.map((draft, idx) => (
                <div
                  key={draft.id}
                  className="grid grid-cols-1 gap-2 rounded-md border border-slate-200/80 bg-white p-2.5 sm:grid-cols-12 sm:items-center"
                >
                  <div className="sm:col-span-6">
                    <Input
                      value={draft.title}
                      onChange={(e) => {
                        const val = e.target.value;
                        setObligationDrafts((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, title: val } : item
                          )
                        );
                      }}
                      className="h-8 text-xs font-medium"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] text-slate-400">Alloc ₹</span>
                      <Input
                        type="number"
                        min="0"
                        value={draft.allocatedStr}
                        onChange={(e) => {
                          const val = e.target.value;
                          setObligationDrafts((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, allocatedStr: val } : item
                            )
                          );
                        }}
                        className="h-8 text-xs tabular-nums"
                      />
                    </div>
                  </div>
                  <div className="sm:col-span-3">
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] text-slate-400">Paid ₹</span>
                      <Input
                        type="number"
                        min="0"
                        value={draft.paidStr}
                        onChange={(e) => {
                          const val = e.target.value;
                          setObligationDrafts((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, paidStr: val } : item
                            )
                          );
                        }}
                        className="h-8 text-xs tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {previewBreakdown && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
              <span className="font-medium text-slate-700">
                Recalculated Safe-to-Spend ({previewBreakdown.daysUntilNextSalary} days to salary):
              </span>
              <div className="flex items-center gap-2">
                <Badge
                  variant={previewBreakdown.isShortfall ? "red" : "emerald"}
                >
                  {formatINR(previewBreakdown.safeToSpendPaise)}
                </Badge>
                <span className="tabular-nums text-slate-500">
                  ({formatINR(previewBreakdown.dailySpendingAllowancePaise)}/day)
                </span>
              </div>
            </div>
          )}

          {errorMsg && (
            <p className="text-xs font-medium text-red-600">{errorMsg}</p>
          )}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="default">
              Save Budget &amp; Recalculate
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
