"use client";

import React, { useState } from "react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatINR } from "@/features/finance/currency";
import { calculateCategoryBreakdown } from "@/features/finance/engine/safe-to-spend";
import type { FinancialLedgerState } from "@/features/finance/types";
import { cn } from "@/lib/utils";

interface CategoryBreakdownCardProps {
  ledger: FinancialLedgerState;
}

const CYCLES = [
  { id: "2026-12", label: "Dec 2026" },
  { id: "2026-11", label: "Nov 2026" },
  { id: "2026-10", label: "Oct 2026" },
];

export function CategoryBreakdownCard({ ledger }: CategoryBreakdownCardProps) {
  const [selectedCycle, setSelectedCycle] = useState(
    ledger.config.activeCycleMonth
  );

  const items = calculateCategoryBreakdown(ledger, selectedCycle);
  const totalSpendPaise = items.reduce((sum, i) => sum + i.amountPaise, 0);

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle>Spending Category Breakdown</CardTitle>
          <CardDescription>
            Recorded consumption spend: {formatINR(totalSpendPaise)} across{" "}
            {items.reduce((s, i) => s + i.transactionCount, 0)} transactions
          </CardDescription>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
          {CYCLES.map((cycle) => {
            const active = selectedCycle === cycle.id;
            return (
              <button
                key={cycle.id}
                type="button"
                onClick={() => setSelectedCycle(cycle.id)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                  active
                    ? "bg-white text-[#0B1528] shadow-2xs"
                    : "text-slate-500 hover:text-slate-800"
                )}
              >
                {cycle.label}
              </button>
            );
          })}
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {items.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">
            No consumption expenses recorded in this cycle yet.
          </p>
        ) : (
          items.slice(0, 6).map((item) => {
            const isEssential = item.classification === "essential_need";
            return (
              <div key={item.category} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="truncate font-medium text-[#0B1528]">
                      {item.label}
                    </span>
                    <Badge
                      variant={isEssential ? "navy" : "amber"}
                      className="text-[10px] px-1.5 py-0 shrink-0"
                    >
                      {isEssential ? "Need" : "Want"}
                    </Badge>
                  </div>

                  <div className="flex items-baseline gap-2 shrink-0 tabular-nums">
                    <span className="font-semibold text-[#0B1528]">
                      {formatINR(item.amountPaise)}
                    </span>
                    <span className="w-10 text-right text-[11px] text-slate-400">
                      {item.sharePercent.toFixed(1)}%
                    </span>
                  </div>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    style={{ width: `${Math.max(3, item.sharePercent)}%` }}
                    className={cn(
                      "h-full rounded-full transition-all duration-300",
                      isEssential ? "bg-[#0B1528]" : "bg-emerald-600"
                    )}
                  />
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
