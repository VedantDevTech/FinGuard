"use client";

import React from "react";
import { CheckCircle2, Clock, SlidersHorizontal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { OBLIGATION_CATEGORY_LABELS } from "@/features/finance/constants";
import { formatINR } from "@/features/finance/currency";
import type { EssentialObligation } from "@/features/finance/types";

interface UpcomingBillsCardProps {
  obligations: EssentialObligation[];
  onPayObligation: (obligationId: string) => void;
  onOpenBudgetEditor: () => void;
}

export function UpcomingBillsCard({
  obligations,
  onPayObligation,
  onOpenBudgetEditor,
}: UpcomingBillsCardProps) {
  const sorted = [...obligations].sort((a, b) => {
    const aRem = Math.max(0, a.allocatedPaise - a.paidPaise);
    const bRem = Math.max(0, b.allocatedPaise - b.paidPaise);
    if (aRem === 0 && bRem > 0) return 1;
    if (bRem === 0 && aRem > 0) return -1;
    return a.dueDateIso.localeCompare(b.dueDateIso);
  });

  const unpaidTotalPaise = obligations.reduce(
    (sum, o) => sum + Math.max(0, o.allocatedPaise - o.paidPaise),
    0
  );

  return (
    <Card id="section-bills" className="h-full flex flex-col">
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle>Upcoming Bills &amp; Reserved Obligations</CardTitle>
          <CardDescription>
            {formatINR(unpaidTotalPaise)} unpaid remaining · Paying a reserved bill reduces bank balance and reservation equally
          </CardDescription>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onOpenBudgetEditor}
          className="self-start sm:self-auto"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-700" />
          Adjust Budgets
        </Button>
      </CardHeader>

      <CardContent className="space-y-2.5">
        {sorted.map((ob) => {
          const remainingPaise = Math.max(0, ob.allocatedPaise - ob.paidPaise);
          const isSettled = remainingPaise === 0;

          return (
            <div
              key={ob.id}
              className="flex flex-col gap-2 rounded-lg border border-slate-200/85 bg-white px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-xs sm:text-[13px] font-semibold text-[#0B1528]">
                    {ob.title}
                  </span>
                  <Badge variant={isSettled ? "emerald" : "muted"}>
                    {OBLIGATION_CATEGORY_LABELS[ob.category]}
                  </Badge>
                </div>

                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                  <span>{ob.payeeLabel}</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3 text-slate-400" />
                    Due {ob.dueDateIso}
                  </span>
                  {ob.paidPaise > 0 && !isSettled && (
                    <span className="text-emerald-700 font-medium">
                      Paid {formatINR(ob.paidPaise)} of{" "}
                      {formatINR(ob.allocatedPaise)}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-1 sm:pt-0 border-t border-slate-100 sm:border-0">
                <div className="text-left sm:text-right tabular-nums">
                  <p className="text-sm font-bold text-[#0B1528]">
                    {isSettled
                      ? formatINR(ob.allocatedPaise)
                      : formatINR(remainingPaise)}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {isSettled ? "Settled in cycle" : "Reserved"}
                  </p>
                </div>

                {isSettled ? (
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    Paid
                  </span>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    data-testid={`pay-obligation-${ob.id}`}
                    onClick={() => onPayObligation(ob.id)}
                  >
                    Pay {formatINR(remainingPaise)}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
