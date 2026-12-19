"use client";

import React from "react";
import { AlertOctagon, AlertTriangle, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatINR } from "@/features/finance/currency";
import type {
  FinancialAlert,
  SafeToSpendBreakdown,
} from "@/features/finance/types";
import { cn } from "@/lib/utils";

interface FinancialAlertsBannerProps {
  alerts: FinancialAlert[];
  breakdown: SafeToSpendBreakdown;
}

export function FinancialAlertsBanner({
  alerts,
  breakdown,
}: FinancialAlertsBannerProps) {
  if (alerts.length === 0) return null;

  return (
    <section aria-label="Financial Guardian Alerts" className="space-y-2.5">
      {alerts.map((alert) => {
        const isCritical = alert.severity === "critical";
        const isWarning = alert.severity === "warning";

        return (
          <div
            key={alert.id}
            role={isCritical ? "alert" : "status"}
            data-testid={alert.id}
            className={cn(
              "flex flex-col gap-2 rounded-xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between",
              isCritical
                ? "border-red-300 bg-red-50/90 text-red-950"
                : isWarning
                  ? "border-amber-200 bg-amber-50/75 text-amber-950"
                  : "border-slate-200 bg-white text-[#0B1528]"
            )}
          >
            <div className="flex items-start gap-3">
              <div className="mt-0.5 shrink-0">
                {isCritical ? (
                  <AlertOctagon className="h-4 w-4 text-red-600" />
                ) : isWarning ? (
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                ) : (
                  <Info className="h-4 w-4 text-emerald-600" />
                )}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-semibold">{alert.title}</p>
                  {isCritical && breakdown.isShortfall && (
                    <Badge variant="red">
                      Shortfall: {formatINR(breakdown.shortfallAmountPaise)}
                    </Badge>
                  )}
                </div>
                <p className="mt-0.5 text-xs opacity-85 leading-relaxed">
                  {alert.description}
                </p>
              </div>
            </div>

            {alert.metricLabel && (
              <div className="shrink-0 pl-7 sm:pl-0">
                <Badge
                  variant={
                    isCritical ? "red" : isWarning ? "amber" : "emerald"
                  }
                >
                  {alert.metricLabel}
                </Badge>
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
