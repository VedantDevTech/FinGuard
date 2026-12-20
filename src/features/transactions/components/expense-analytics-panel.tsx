"use client";

import React, { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CalendarClock,
  CheckCircle2,
  Coins,
  Plus,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DETAILED_CATEGORY_LABELS } from "@/features/finance/constants";
import { formatINR, paiseToRupees } from "@/features/finance/currency";
import type { RecurringPaymentCandidate } from "@/features/finance/types";
import type { ExpenseAnalyticsReport } from "../engine/analytics-and-behavior";
import { cn } from "@/lib/utils";

interface ExpenseAnalyticsPanelProps {
  analytics: ExpenseAnalyticsReport;
  recurringCandidates: RecurringPaymentCandidate[];
  onPromoteRecurringToObligation: (
    candidate: RecurringPaymentCandidate
  ) => void | Promise<void>;
}

export function ExpenseAnalyticsPanel({
  analytics,
  recurringCandidates,
  onPromoteRecurringToObligation,
}: ExpenseAnalyticsPanelProps) {
  const [dismissedSignalIds, setDismissedSignalIds] = useState<string[]>([]);
  const [dismissedRecurringIds, setDismissedRecurringIds] = useState<string[]>(
    []
  );

  const visibleSignals = analytics.behavioralSignals.filter(
    (s) => !dismissedSignalIds.includes(s.id)
  );
  const visibleRecurring = recurringCandidates.filter(
    (r) => !dismissedRecurringIds.includes(r.id)
  );

  const dailyChartData = analytics.dailyTrend.map((d) => ({
    label: d.shortLabel,
    Essential: Math.round(paiseToRupees(d.essentialPaise)),
    Discretionary: Math.round(paiseToRupees(d.discretionaryPaise)),
  }));

  const weeklyChartData = analytics.weeklyPatterns.map((w) => ({
    day: w.dayName,
    Essential: Math.round(paiseToRupees(w.essentialPaise)),
    Discretionary: Math.round(paiseToRupees(w.discretionaryPaise)),
  }));

  const totalPurpose =
    analytics.purposeSplit.essentialPaise +
    analytics.purposeSplit.discretionaryPaise;
  const essentialPct =
    totalPurpose > 0
      ? Math.round((analytics.purposeSplit.essentialPaise / totalPurpose) * 100)
      : 0;
  const discretionaryPct = totalPurpose > 0 ? 100 - essentialPct : 0;

  return (
    <div className="space-y-6">
      {/* 1. Grounded Numeric Insights & Purpose Ratios */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Sparkles className="h-4 w-4 text-[#007A38]" />
              <span>Verified Ledger Insights</span>
            </CardTitle>
            <CardDescription>
              Computed deterministically from your recorded and imported
              transactions
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {analytics.deterministicInsights.map((line, i) => (
              <div
                key={i}
                className="rounded-lg border border-slate-200/80 bg-[#F7F9FC] px-3.5 py-2.5 text-xs font-medium text-[#041335]"
              >
                {line}
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">
              Essential vs. Discretionary &amp; Savings Rate
            </CardTitle>
            <CardDescription>
              Structural breakdown of consumption and recurring load
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <div className="flex justify-between text-xs font-medium text-[#041335]">
                <span>
                  Essential ({essentialPct}% ·{" "}
                  {formatINR(analytics.purposeSplit.essentialPaise)})
                </span>
                <span>
                  Discretionary ({discretionaryPct}% ·{" "}
                  {formatINR(analytics.purposeSplit.discretionaryPaise)})
                </span>
              </div>
              <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-slate-100">
                <div
                  style={{ width: `${essentialPct}%` }}
                  className="bg-[#041335] transition-all"
                />
                <div
                  style={{ width: `${discretionaryPct}%` }}
                  className="bg-[#00B44C] transition-all"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="rounded-xl border border-slate-200/90 bg-[#F7F9FC] p-3">
                <p className="text-[11px] text-slate-500">Savings Rate</p>
                <p className="mt-0.5 font-mono text-lg font-bold text-[#007A38]">
                  {analytics.savingsRatePercent}%
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/90 bg-[#F7F9FC] p-3">
                <p className="text-[11px] text-slate-500">
                  Recurring Bill Burden
                </p>
                <p className="mt-0.5 font-mono text-lg font-bold text-[#041335]">
                  {analytics.recurringBurdenPercent}%
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 2. Daily Spending Trend & Weekly Day-of-Week Pattern */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <TrendingUp className="h-4 w-4 text-[#007A38]" />
              <span>Daily Spending Trend (₹)</span>
            </CardTitle>
            <CardDescription>
              Essential commitments vs. discretionary wants by transaction date
            </CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {dailyChartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                No consumption transactions in the selected date range.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar
                    dataKey="Essential"
                    stackId="a"
                    fill="#041335"
                    radius={[0, 0, 0, 0]}
                  />
                  <Bar
                    dataKey="Discretionary"
                    stackId="a"
                    fill="#00B44C"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">
              Day-of-Week Spending Pattern (₹)
            </CardTitle>
            <CardDescription>
              Compare weekday routines against weekend discretionary spikes
            </CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="Essential" stackId="w" fill="#041335" />
                <Bar
                  dataKey="Discretionary"
                  stackId="w"
                  fill="#00B44C"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* 3. Category, Top Merchants, Payment Rails & Bank-Wise Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">
              Category-Wise Spending Breakdown
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {analytics.categoryBreakdown.length === 0 ? (
              <p className="text-xs text-slate-400">
                No category expenses recorded in this period.
              </p>
            ) : (
              analytics.categoryBreakdown.slice(0, 8).map((c) => (
                <div key={c.detailedCategory} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#041335]">
                      {c.label}{" "}
                      <span className="text-slate-400">({c.count})</span>
                    </span>
                    <span className="font-mono font-semibold text-[#041335]">
                      {formatINR(c.amountPaise)} ({c.sharePercent}%)
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      style={{ width: `${Math.min(100, c.sharePercent)}%` }}
                      className={cn(
                        "h-full rounded-full",
                        c.primaryPurpose === "essential" ||
                          c.primaryPurpose === "debt_repayment"
                          ? "bg-[#041335]"
                          : "bg-[#00B44C]"
                      )}
                    />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">
              Top Merchants &amp; Payment Method Distribution
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Top Merchants
              </p>
              {analytics.topMerchants.slice(0, 5).map((m) => (
                <div
                  key={m.normalizedMerchant}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-[#F7F9FC] px-3 py-1.5 text-xs"
                >
                  <div className="truncate pr-2">
                    <span className="font-medium text-[#041335]">
                      {m.displayMerchant}
                    </span>
                    <span className="ml-1.5 text-[11px] text-slate-400">
                      · {m.count}x ·{" "}
                      {DETAILED_CATEGORY_LABELS[m.detailedCategory]}
                    </span>
                  </div>
                  <span className="font-mono font-semibold text-[#041335]">
                    {formatINR(m.amountPaise)}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-2 pt-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Payment Rails &amp; Source Accounts
              </p>
              <div className="flex flex-wrap gap-1.5">
                {analytics.paymentMethods.map((pm) => (
                  <Badge key={pm.paymentMode} variant="muted" className="text-xs">
                    {pm.label}: {formatINR(pm.amountPaise)} ({pm.sharePercent}%)
                  </Badge>
                ))}
              </div>
              <div className="space-y-1 pt-1">
                {analytics.bankBreakdown.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between text-xs text-slate-600"
                  >
                    <span className="truncate">{b.label}</span>
                    <span className="font-mono text-[#041335]">
                      Out {formatINR(b.expensePaise)} · In{" "}
                      {formatINR(b.incomePaise)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 4. Small-Expense Accumulation & Behavioral Intelligence */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Coins className="h-4 w-4 text-[#007A38]" />
              <span>Small-Expense Accumulation</span>
            </CardTitle>
            <CardDescription>
              Actual recorded micro-spends this cycle + annualized pace
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {analytics.smallExpenseAccumulations.length === 0 ? (
              <p className="text-xs text-slate-400">
                No repeated small habits (≥ 3 occurrences) detected in the
                active cycle yet.
              </p>
            ) : (
              analytics.smallExpenseAccumulations.slice(0, 5).map((item) => (
                <div
                  key={item.categoryOrMerchant}
                  className="rounded-xl border border-slate-200/90 bg-[#F7F9FC] p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#041335]">
                      {item.categoryOrMerchant}
                    </span>
                    <span className="font-mono font-bold text-[#041335]">
                      {formatINR(item.recordedMonthlyTotalPaise)}/mo
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600">
                    {item.occurrenceCount} payments · Avg{" "}
                    {formatINR(item.averageTicketPaise)} · Projected{" "}
                    <strong className="text-[#007A38]">
                      {formatINR(item.projectedAnnualPaise)}/yr
                    </strong>
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-400">
                    {item.projectionAssumption}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">
              Behavioral Financial Intelligence
            </CardTitle>
            <CardDescription>
              Explainable spending patterns and respectful recommendations (dismiss
              any time)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {visibleSignals.length === 0 ? (
              <p className="text-xs text-slate-500">
                No active behavioral warnings—your current spending cadence looks
                steady and well-paced.
              </p>
            ) : (
              visibleSignals.map((sig) => (
                <div
                  key={sig.id}
                  className={cn(
                    "rounded-xl border p-3.5 text-xs",
                    sig.severity === "high"
                      ? "border-red-200 bg-red-50/50"
                      : sig.severity === "caution"
                        ? "border-amber-200 bg-amber-50/50"
                        : "border-slate-200 bg-white"
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-[#041335]">{sig.title}</p>
                      <Badge
                        variant={
                          sig.severity === "high"
                            ? "red"
                            : sig.severity === "caution"
                              ? "amber"
                              : "emerald"
                        }
                        className="text-[10px]"
                      >
                        {sig.metricBadge}
                      </Badge>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDismissedSignalIds((prev) => [...prev, sig.id])
                      }
                      aria-label={`Dismiss ${sig.title}`}
                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="mt-1 text-slate-600">{sig.explanation}</p>
                  <p className="mt-1.5 font-medium text-[#007A38]">
                    Tip: {sig.recommendation}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* 5. Detected Recurring Payments & Obligations Suggestions */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <CalendarClock className="h-4 w-4 text-[#007A38]" />
            <span>Recurring Payment Intelligence</span>
          </CardTitle>
          <CardDescription>
            Detected recurring salaries, rent, bills, EMIs, and subscriptions—nothing
            is reserved without your explicit confirmation
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {visibleRecurring.length === 0 ? (
            <p className="text-xs text-slate-400">
              Import or record at least two cycles of transactions to detect
              recurring payment schedules automatically.
            </p>
          ) : (
            visibleRecurring.map((rec) => (
              <div
                key={rec.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-[#F7F9FC] px-4 py-3 text-xs"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#041335]">
                      {rec.merchantDisplay}
                    </span>
                    <Badge variant="muted" className="text-[10px]">
                      {DETAILED_CATEGORY_LABELS[rec.detailedCategory]}
                    </Badge>
                    <Badge variant="emerald" className="text-[10px]">
                      {Math.round(rec.confidence * 100)}% confidence
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-slate-500">
                    {rec.evidenceSummary} · Est. next: {rec.estimatedNextDateIso}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-bold text-[#041335]">
                    {formatINR(rec.averageAmountPaise)}
                  </span>
                  {rec.alreadyLinkedObligationId ? (
                    <Badge variant="emerald" className="gap-1">
                      <CheckCircle2 className="h-3 w-3" />
                      Already Reserved
                    </Badge>
                  ) : rec.detailedCategory !== "salary" ? (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          void onPromoteRecurringToObligation(rec)
                        }
                        className="h-7 text-xs"
                      >
                        <Plus className="h-3 w-3 text-[#007A38]" />
                        Reserve Monthly
                      </Button>
                      <button
                        type="button"
                        onClick={() =>
                          setDismissedRecurringIds((prev) => [...prev, rec.id])
                        }
                        aria-label={`Dismiss ${rec.merchantDisplay}`}
                        className="rounded p-1 text-slate-400 hover:bg-slate-200/60 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : (
                    <Badge variant="muted">Income Cadence</Badge>
                  )}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
