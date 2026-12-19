"use client";

import React from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatINR } from "@/features/finance/currency";
import type { SafeToSpendBreakdown } from "@/features/finance/types";

interface SalaryAllocationCardProps {
  breakdown: SafeToSpendBreakdown;
  monthlySalaryPaise: number;
  onOpenEditor: () => void;
}

interface AllocationSegment {
  key: string;
  label: string;
  amountPaise: number;
  colorClass: string;
  dotClass: string;
}

export function SalaryAllocationCard({
  breakdown,
  monthlySalaryPaise,
  onOpenEditor,
}: SalaryAllocationCardProps) {
  const positiveSafe = Math.max(0, breakdown.safeToSpendPaise);

  const segments: AllocationSegment[] = [
    {
      key: "protected",
      label: "Protected Savings",
      amountPaise: breakdown.protectedSavingsPaise,
      colorClass: "bg-[#0B1528]",
      dotClass: "bg-[#0B1528]",
    },
    {
      key: "obligations",
      label: "Unpaid Essential Bills",
      amountPaise: breakdown.remainingUnpaidObligationsPaise,
      colorClass: "bg-amber-500",
      dotClass: "bg-amber-500",
    },
    {
      key: "goal",
      label: "Monthly Savings Goal",
      amountPaise: breakdown.remainingSavingsReservationPaise,
      colorClass: "bg-teal-500",
      dotClass: "bg-teal-500",
    },
    ...(breakdown.uncoveredCreditCommitmentsPaise > 0
      ? [
          {
            key: "credit",
            label: "Unbilled Card Reserve",
            amountPaise: breakdown.uncoveredCreditCommitmentsPaise,
            colorClass: "bg-orange-500",
            dotClass: "bg-orange-500",
          },
        ]
      : []),
    {
      key: "safe",
      label: "Safe-to-Spend",
      amountPaise: positiveSafe,
      colorClass: "bg-emerald-600",
      dotClass: "bg-emerald-600",
    },
  ];

  const totalClaimsPaise = segments.reduce((acc, s) => acc + s.amountPaise, 0);

  return (
    <Card>
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle>Liquid Balance &amp; Salary Allocation</CardTitle>
          <CardDescription>
            How your {formatINR(breakdown.eligibleLiquidBalancePaise)} liquid funds are virtually ring-fenced (Monthly net salary: {formatINR(monthlySalaryPaise)})
          </CardDescription>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onOpenEditor}
          className="self-start sm:self-auto"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-700" />
          Edit Allocations
        </Button>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Stacked Horizontal Allocation Bar */}
        <div className="space-y-1.5">
          <div
            className="flex h-4 w-full overflow-hidden rounded-full bg-slate-100 p-0.5 ring-1 ring-inset ring-slate-200"
            role="img"
            aria-label="Proportional allocation of liquid bank balances"
          >
            {totalClaimsPaise > 0 &&
              segments.map((seg) => {
                if (seg.amountPaise <= 0) return null;
                const widthPct = (seg.amountPaise / totalClaimsPaise) * 100;
                return (
                  <div
                    key={seg.key}
                    style={{ width: `${widthPct}%` }}
                    title={`${seg.label}: ${formatINR(seg.amountPaise)}`}
                    className={`${seg.colorClass} h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full`}
                  />
                );
              })}
          </div>

          {breakdown.isShortfall && (
            <p className="text-xs font-medium text-red-700">
              Total reservations ({formatINR(totalClaimsPaise)}) exceed liquid funds ({formatINR(breakdown.eligibleLiquidBalancePaise)}) by {formatINR(breakdown.shortfallAmountPaise)}.
            </p>
          )}
        </div>

        {/* Legend Grid */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
          {segments.map((seg) => {
            const pct =
              totalClaimsPaise > 0
                ? Math.round((seg.amountPaise / totalClaimsPaise) * 100)
                : 0;
            return (
              <div
                key={seg.key}
                className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2"
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${seg.dotClass}`}
                  />
                  <span className="truncate text-[11px] font-medium text-slate-600">
                    {seg.label}
                  </span>
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-1">
                  <span className="tabular-nums text-sm font-semibold text-[#0B1528]">
                    {formatINR(seg.amountPaise)}
                  </span>
                  <span className="tabular-nums text-[11px] text-slate-400">
                    {pct}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
