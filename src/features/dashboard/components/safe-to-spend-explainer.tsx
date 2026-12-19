"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronDown,
  ChevronUp,
  Info,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { formatINR } from "@/features/finance/currency";
import type { SafeToSpendBreakdown } from "@/features/finance/types";
import { cn } from "@/lib/utils";

interface SafeToSpendExplainerProps {
  breakdown: SafeToSpendBreakdown;
  expanded: boolean;
  onToggle: () => void;
}

export function SafeToSpendExplainer({
  breakdown,
  expanded,
  onToggle,
}: SafeToSpendExplainerProps) {
  return (
    <Card className="overflow-hidden border-slate-200/90">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-slate-50/80 cursor-pointer"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B1528]">
            {breakdown.isShortfall ? (
              <ShieldAlert className="h-4 w-4 text-red-600" />
            ) : (
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
            )}
            How Your {formatINR(breakdown.safeToSpendPaise)} Safe-to-Spend Is Calculated
          </span>
          <Badge variant="muted" className="hidden sm:inline-flex">
            Virtual Reservation Engine · Integer Paise Precision
          </Badge>
        </div>

        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 shrink-0">
          <span>{expanded ? "Hide Breakdown" : "Inspect Formula"}</span>
          {expanded ? (
            <ChevronUp className="h-4 w-4" />
          ) : (
            <ChevronDown className="h-4 w-4" />
          )}
        </span>
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="border-t border-slate-200/80 bg-slate-50/50 px-5 py-4">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="lg:col-span-7 space-y-2">
                  <FormulaRow
                    sign="+"
                    label="Current Eligible Liquid Balances"
                    sublabel={
                      breakdown.cashWalletBalancePaise > 0
                        ? `Bank accounts (${formatINR(breakdown.combinedBankBalancePaise)}) + Cash Wallet (${formatINR(breakdown.cashWalletBalancePaise)})`
                        : "Combined balance across primary salary & savings accounts"
                    }
                    amount={formatINR(breakdown.eligibleLiquidBalancePaise)}
                    tone="positive"
                  />

                  <FormulaRow
                    sign="−"
                    label="Protected Existing Savings"
                    sublabel="Emergency & prior savings virtually ring-fenced across accounts"
                    amount={formatINR(breakdown.protectedSavingsPaise)}
                    tone="deduction"
                  />

                  <FormulaRow
                    sign="−"
                    label="Remaining Unpaid Essential Obligations"
                    sublabel={`Total monthly budget ${formatINR(breakdown.totalAllocatedObligationsPaise)} minus ${formatINR(breakdown.totalPaidObligationsPaise)} already paid`}
                    amount={formatINR(breakdown.remainingUnpaidObligationsPaise)}
                    tone="deduction"
                  />

                  <FormulaRow
                    sign="−"
                    label="Additional Monthly Savings Goal Reservation"
                    sublabel="Current salary-cycle target reserved before discretionary spending"
                    amount={formatINR(breakdown.remainingSavingsReservationPaise)}
                    tone="deduction"
                  />

                  <FormulaRow
                    sign="−"
                    label="Uncovered Credit Card Commitments"
                    sublabel={
                      breakdown.coveredCreditCardDuesPaise > 0
                        ? `New unbilled card spends (${formatINR(breakdown.coveredCreditCardDuesPaise)} statement due already included in Obligations)`
                        : "Unbilled credit card purchases not yet covered in obligations"
                    }
                    amount={formatINR(breakdown.uncoveredCreditCommitmentsPaise)}
                    tone="deduction"
                  />

                  <div
                    className={cn(
                      "mt-2 flex items-center justify-between rounded-lg border px-3.5 py-2.5",
                      breakdown.isShortfall
                        ? "border-red-200 bg-red-50 text-red-900"
                        : "border-emerald-200 bg-emerald-50/80 text-emerald-950"
                    )}
                  >
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide">
                        = Actual Safe-to-Spend Balance
                      </p>
                      <p className="text-[11px] opacity-80">
                        {breakdown.isShortfall
                          ? `Shortfall of ${formatINR(breakdown.shortfallAmountPaise)} — obligations exceed unreserved cash`
                          : `Divided across ${breakdown.daysUntilNextSalary} days until next salary = ${formatINR(breakdown.dailySpendingAllowancePaise, { paiseDisplay: "never" })}/day`}
                      </p>
                    </div>
                    <span className="tabular-nums text-lg font-bold">
                      {formatINR(breakdown.safeToSpendPaise)}
                    </span>
                  </div>
                </div>

                <div className="lg:col-span-5 flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0B1528]">
                      <Info className="h-3.5 w-3.5 text-emerald-600" />
                      Guardian Accounting Guarantees
                    </div>
                    <ul className="space-y-2 text-xs text-slate-600 leading-relaxed">
                      <li>
                        <strong className="text-slate-800">Virtual Reservation Only:</strong>{" "}
                        FinGuard AI never blocks bank accounts or moves real money; reservations are intelligent accounting guardrails.
                      </li>
                      <li>
                        <strong className="text-slate-800">No Credit Limit Illusion:</strong>{" "}
                        Your {formatINR(breakdown.unusedCreditLimitPaise)} unused credit card limit is strictly excluded from available cash.
                      </li>
                      <li>
                        <strong className="text-slate-800">Zero Double Counting:</strong>{" "}
                        Paying a reserved bill reduces both your bank balance and remaining obligation equally, keeping Safe-to-Spend steady. Self-transfers between owned accounts never distort cashflow.
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}

function FormulaRow({
  sign,
  label,
  sublabel,
  amount,
  tone,
}: {
  sign: "+" | "−";
  label: string;
  sublabel: string;
  amount: string;
  tone: "positive" | "deduction";
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg bg-white px-3.5 py-2 border border-slate-200/70">
      <div className="flex items-start gap-2.5">
        <span
          className={cn(
            "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded text-xs font-bold",
            tone === "positive"
              ? "bg-slate-100 text-[#0B1528]"
              : "bg-amber-50 text-amber-800"
          )}
        >
          {sign}
        </span>
        <div>
          <p className="text-xs font-semibold text-[#0B1528]">{label}</p>
          <p className="text-[11px] text-slate-500">{sublabel}</p>
        </div>
      </div>
      <span
        className={cn(
          "tabular-nums text-sm font-semibold shrink-0",
          tone === "positive" ? "text-[#0B1528]" : "text-slate-700"
        )}
      >
        {tone === "deduction" ? `−${amount}` : amount}
      </span>
    </div>
  );
}
