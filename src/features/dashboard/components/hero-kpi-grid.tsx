"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Landmark,
  Lock,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { formatINR } from "@/features/finance/currency";
import type { SafeToSpendBreakdown } from "@/features/finance/types";
import { cn } from "@/lib/utils";

interface HeroKpiGridProps {
  breakdown: SafeToSpendBreakdown;
  bankAccountCount: number;
  unpaidObligationCount: number;
  isFormulaExpanded: boolean;
  onToggleFormula: () => void;
  workspaceMode?: "demo" | "personal";
}

export function HeroKpiGrid({
  breakdown,
  bankAccountCount,
  unpaidObligationCount,
  isFormulaExpanded,
  onToggleFormula,
  workspaceMode = "demo",
}: HeroKpiGridProps) {
  const isShortfall = breakdown.isShortfall;

  return (
    <section
      id="section-overview"
      aria-label="Key Financial Summary"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      {/* 1. SAFE-TO-SPEND BALANCE (HERO INNOVATION CARD) */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
      >
        <Card
          className={cn(
            "relative h-full p-5 transition-colors",
            isShortfall
              ? "border-red-300 bg-red-50/40 ring-1 ring-inset ring-red-500/15"
              : "border-emerald-300/90 bg-emerald-50/35 ring-1 ring-inset ring-emerald-600/15"
          )}
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              Safe-to-Spend Balance
            </span>
            <Badge variant={isShortfall ? "red" : "emerald"}>
              {isShortfall ? (
                <>
                  <AlertTriangle className="h-3 w-3" />
                  Shortfall
                </>
              ) : (
                <>
                  <ShieldCheck className="h-3 w-3" />
                  Truly Available
                </>
              )}
            </Badge>
          </div>

          <div className="mt-3 flex items-baseline gap-2">
            <p
              data-testid="kpi-safe-to-spend"
              className={cn(
                "tabular-nums text-3xl font-bold tracking-tight",
                isShortfall ? "text-red-700" : "text-[#047857]"
              )}
            >
              {formatINR(breakdown.safeToSpendPaise)}
            </p>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-3 text-xs">
            {isShortfall ? (
              <span className="font-medium text-red-700">
                Shortfall of {formatINR(breakdown.shortfallAmountPaise)} before next salary
              </span>
            ) : (
              <span className="text-slate-600">
                <strong className="tabular-nums font-semibold text-[#0B1528]">
                  {formatINR(breakdown.dailySpendingAllowancePaise, {
                    paiseDisplay: "never",
                  })}
                </strong>
                /day · {breakdown.daysUntilNextSalary}d to salary
              </span>
            )}

            <button
              type="button"
              onClick={onToggleFormula}
              className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:text-emerald-950 cursor-pointer"
              aria-expanded={isFormulaExpanded}
            >
              <span>Why?</span>
              {isFormulaExpanded ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </Card>
      </motion.div>

      {/* 2. COMBINED BANK BALANCE */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, delay: 0.04 }}
      >
        <Card className="h-full p-5">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Combined Bank Balance
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-100 text-slate-700">
              <Landmark className="h-4 w-4" />
            </span>
          </div>

          <p
            data-testid="kpi-combined-balance"
            className="mt-3 tabular-nums text-3xl font-bold tracking-tight text-[#0B1528]"
          >
            {formatINR(breakdown.combinedBankBalancePaise)}
          </p>

          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
            <span>Across {bankAccountCount} owned bank accounts</span>
            {breakdown.cashWalletBalancePaise > 0 ? (
              <span className="tabular-nums font-medium text-slate-700">
                +{formatINR(breakdown.cashWalletBalancePaise)} Cash
              </span>
            ) : workspaceMode === "personal" ? (
              <span className="text-[11px] text-slate-600 font-medium">
                Manual Ledger
              </span>
            ) : (
              <span className="text-[11px] text-amber-700 font-medium">
                Simulated Demo
              </span>
            )}
          </div>
        </Card>
      </motion.div>

      {/* 3. PROTECTED SAVINGS */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, delay: 0.08 }}
      >
        <Card className="h-full p-5">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Protected Savings
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-50 text-emerald-700">
              <Lock className="h-4 w-4" />
            </span>
          </div>

          <p
            data-testid="kpi-protected-savings"
            className="mt-3 tabular-nums text-3xl font-bold tracking-tight text-[#0B1528]"
          >
            {formatINR(breakdown.protectedSavingsPaise)}
          </p>

          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
            <span>Virtually ring-fenced</span>
            <span className="tabular-nums font-medium text-emerald-700">
              +{formatINR(breakdown.remainingSavingsReservationPaise)}/mo goal
            </span>
          </div>
        </Card>
      </motion.div>

      {/* 4. UPCOMING OBLIGATIONS */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, delay: 0.12 }}
      >
        <Card className="h-full p-5">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Upcoming Obligations
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-amber-50 text-amber-700">
              <CalendarClock className="h-4 w-4" />
            </span>
          </div>

          <p
            data-testid="kpi-upcoming-obligations"
            className="mt-3 tabular-nums text-3xl font-bold tracking-tight text-[#0B1528]"
          >
            {formatINR(breakdown.remainingUnpaidObligationsPaise)}
          </p>

          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
            <span>{unpaidObligationCount} unpaid bills &amp; budgets</span>
            <span className="inline-flex items-center gap-1 tabular-nums text-slate-600">
              <Wallet className="h-3 w-3 text-slate-400" />
              {formatINR(breakdown.totalPaidObligationsPaise)} paid
            </span>
          </div>
        </Card>
      </motion.div>
    </section>
  );
}
