"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  BarChart3,
  CalendarClock,
  Landmark,
  LayoutDashboard,
  Lock,
  PiggyBank,
} from "lucide-react";
import { AccountSummaryCards } from "@/features/accounts/components/account-summary-cards";
import { CategoryBreakdownCard } from "@/features/dashboard/components/category-breakdown-card";
import { IncomeExpenseChart } from "@/features/dashboard/components/income-expense-chart";
import { formatINR } from "@/features/finance/currency";
import { createInitialDemoLedgerState } from "@/features/finance/data/synthetic-indian-data";
import {
  calculateMonthlyCashflowTrend,
  calculateSafeToSpend,
} from "@/features/finance/engine/safe-to-spend";
import { cn } from "@/lib/utils";

type ShowcaseTabId =
  | "overview"
  | "accounts"
  | "expenses"
  | "payments"
  | "savings";

const SHOWCASE_TABS: {
  id: ShowcaseTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "overview", label: "Financial overview", icon: LayoutDashboard },
  { id: "accounts", label: "Accounts and cards", icon: Landmark },
  { id: "expenses", label: "Expense intelligence", icon: BarChart3 },
  { id: "payments", label: "Upcoming payments", icon: CalendarClock },
  { id: "savings", label: "Savings", icon: PiggyBank },
];

export function ProductShowcaseSection() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<ShowcaseTabId>("overview");

  const demoLedger = useMemo(() => createInitialDemoLedgerState(), []);
  const breakdown = useMemo(
    () => calculateSafeToSpend(demoLedger),
    [demoLedger]
  );
  const cashflowTrend = useMemo(
    () => calculateMonthlyCashflowTrend(demoLedger),
    [demoLedger]
  );

  return (
    <section className="border-b border-slate-200/75 bg-white py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#007A38]">
              Unified Workspace
            </p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-[#041335] sm:text-4xl">
              Your entire financial life, in one place.
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#64748B]">
              Inspect live views built with the same components powering the
              FinGuard AI application—from consolidated Indian bank balances to
              category-level UPI intelligence.
            </p>
          </div>

          <Link
            href="/dashboard"
            className="inline-flex h-9 items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-[#F6F8FA] px-3.5 text-xs font-semibold text-[#041335] transition-colors hover:bg-slate-200/60 sm:self-auto"
          >
            <span>Open Interactive Dashboard</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-[#007A38]" />
          </Link>
        </div>

        {/* Interactive Tab Selector */}
        <div
          role="tablist"
          aria-label="Product Showcase Views"
          className="mt-8 flex flex-wrap gap-2 border-b border-slate-200 pb-4"
        >
          {SHOWCASE_TABS.map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-[13px] font-medium transition-all cursor-pointer",
                  selected
                    ? "bg-[#041335] text-white shadow-2xs"
                    : "bg-[#F6F8FA] text-[#334155] hover:bg-slate-200/70 hover:text-[#041335]"
                )}
              >
                <Icon
                  className={cn(
                    "h-3.5 w-3.5",
                    selected ? "text-[#00B44C]" : "text-[#64748B]"
                  )}
                />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Application Window Frame */}
        <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200/95 bg-[#F6F8FA] shadow-[0_18px_45px_-18px_rgba(4,19,53,0.12)]">
          {/* Subtle Window Top Bar */}
          <div className="flex items-center justify-between border-b border-slate-200/90 bg-white px-4 py-2.5">
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-200" />
              <span className="h-2.5 w-2.5 rounded-full bg-slate-200" />
              <span className="h-2.5 w-2.5 rounded-full bg-slate-200" />
              <span className="ml-2 text-[11px] font-medium text-[#64748B]">
                finguard.ai/dashboard · Synthetic Indian Demo Ledger
              </span>
            </div>
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded bg-[#00B44C]/10 px-2 py-0.5 text-[11px] font-medium text-[#007A38]">
              Live Engine Component
            </span>
          </div>

          <div className="p-4 sm:p-6">
            {activeTab === "overview" && (
              <div className="space-y-5">
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <div className="rounded-xl border border-[#00B44C]/35 bg-white p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#007A38]">
                      Safe-to-Spend
                    </p>
                    <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#007A38]">
                      {formatINR(breakdown.safeToSpendPaise)}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      {formatINR(breakdown.dailySpendingAllowancePaise, {
                        paiseDisplay: "never",
                      })}
                      /day · 13d to salary
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Combined Balance
                    </p>
                    <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#041335]">
                      {formatINR(breakdown.combinedBankBalancePaise)}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      HDFC · ICICI · SBI
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Protected Savings
                    </p>
                    <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#041335]">
                      {formatINR(breakdown.protectedSavingsPaise)}
                    </p>
                    <p className="mt-1 text-xs text-[#007A38]">
                      +{formatINR(breakdown.remainingSavingsReservationPaise)}/mo
                      goal
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Unpaid Bills
                    </p>
                    <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#041335]">
                      {formatINR(breakdown.remainingUnpaidObligationsPaise)}
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      9 obligations reserved
                    </p>
                  </div>
                </div>

                <IncomeExpenseChart data={cashflowTrend} />
              </div>
            )}

            {activeTab === "accounts" && (
              <AccountSummaryCards
                accounts={demoLedger.accounts}
                debitCards={demoLedger.debitCards}
                creditCards={demoLedger.creditCards}
                loans={demoLedger.loans}
                breakdown={breakdown}
                cashTrackingEnabled={demoLedger.config.cashTrackingEnabled}
              />
            )}

            {activeTab === "expenses" && (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <CategoryBreakdownCard ledger={demoLedger} />
                </div>
                <div className="lg:col-span-5 flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#007A38]">
                      Transaction Intelligence
                    </p>
                    <h3 className="mt-1.5 text-base font-semibold text-[#041335]">
                      Needs vs. Wants Without Double Counting
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
                      Switch between Dec, Nov, and Oct 2026 cycles on the left.
                      FinGuard classifies every UPI scan, NACH auto-debit, and
                      card charge while automatically excluding self-transfers
                      and credit card bill settlements from consumption totals.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => router.push("/dashboard")}
                    className="mt-6 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#041335] px-4 text-xs font-medium text-white hover:bg-[#0a2158] cursor-pointer"
                  >
                    <span>Record &amp; Test Transactions Live</span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-[#00B44C]" />
                  </button>
                </div>
              </div>
            )}

            {activeTab === "payments" && (
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-slate-100">
                  <div>
                    <h3 className="text-base font-semibold text-[#041335]">
                      Reserved Monthly Commitments ({formatINR(breakdown.remainingUnpaidObligationsPaise)})
                    </h3>
                    <p className="text-xs text-[#64748B]">
                      Funds are virtually ring-fenced on payday so upcoming bills never collide with daily UPI spend.
                    </p>
                  </div>
                  <Link
                    href="/dashboard"
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#007A38] px-3 text-xs font-medium text-white hover:bg-[#041335] self-start sm:self-auto"
                  >
                    <span>Settle Bills in Demo</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {demoLedger.obligations.map((ob) => (
                    <div
                      key={ob.id}
                      className="flex items-center justify-between rounded-lg border border-slate-200/80 bg-[#F6F8FA]/60 px-3.5 py-2.5"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="truncate text-xs font-semibold text-[#041335]">
                          {ob.title}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          Due {ob.dueDateIso}
                        </p>
                      </div>
                      <span className="font-mono-tabular text-xs font-bold text-[#041335] shrink-0">
                        {formatINR(ob.allocatedPaise)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === "savings" && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#007A38]">
                      <Lock className="h-3.5 w-3.5" />
                      Active in Phase 1
                    </span>
                    <span className="rounded bg-[#00B44C]/10 px-2 py-0.5 text-[10px] font-semibold text-[#007A38]">
                      Live Guardrail
                    </span>
                  </div>
                  <h3 className="mt-2 text-base font-semibold text-[#041335]">
                    Protected Savings &amp; Monthly Reservation
                  </h3>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Your {formatINR(breakdown.protectedSavingsPaise)} emergency
                    reserve across ICICI and SBI plus your{" "}
                    {formatINR(breakdown.remainingSavingsReservationPaise)}{" "}
                    monthly goal are automatically deducted before Safe-to-Spend
                    is shown.
                  </p>
                  <div className="mt-4 space-y-2.5">
                    <div className="rounded-lg border border-slate-200/80 bg-[#F6F8FA] p-3 flex items-center justify-between">
                      <span className="text-xs font-medium text-[#041335]">
                        Emergency Reserve Lock (ICICI + SBI)
                      </span>
                      <span className="font-mono-tabular text-sm font-bold text-[#041335]">
                        {formatINR(breakdown.protectedSavingsPaise)}
                      </span>
                    </div>
                    <div className="rounded-lg border border-[#00B44C]/30 bg-[#00B44C]/[0.06] p-3 flex items-center justify-between">
                      <span className="text-xs font-medium text-[#041335]">
                        December Cycle Savings Reservation
                      </span>
                      <span className="font-mono-tabular text-sm font-bold text-[#007A38]">
                        +{formatINR(breakdown.remainingSavingsReservationPaise)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-6 rounded-xl border border-dashed border-slate-300 bg-white p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#64748B]">
                      Goal-Based Wealth Buckets
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-[#334155]">
                      Illustrative Phase 2 Preview
                    </span>
                  </div>
                  <h3 className="mt-2 text-base font-semibold text-[#041335]">
                    Upcoming Dedicated Goal Vaults
                  </h3>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Illustrative preview of multi-goal target tracking planned
                    for Phase 2—without automatic investment execution or
                    guaranteed return claims.
                  </p>
                  <div className="mt-4 space-y-3">
                    {[
                      {
                        name: "6-Month Emergency Cushion",
                        saved: "₹1,80,000",
                        target: "₹3,00,000",
                        pct: 60,
                      },
                      {
                        name: "Annual Health & Parents Buffer",
                        saved: "₹45,000",
                        target: "₹60,000",
                        pct: 75,
                      },
                    ].map((goal) => (
                      <div key={goal.name} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-[#041335]">
                            {goal.name}
                          </span>
                          <span className="font-mono-tabular text-[#64748B]">
                            {goal.saved} / {goal.target}
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            style={{ width: `${goal.pct}%` }}
                            className="h-full rounded-full bg-[#041335]"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
