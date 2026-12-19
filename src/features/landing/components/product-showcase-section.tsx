"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  BarChart3,
  CalendarClock,
  Landmark,
  LayoutDashboard,
} from "lucide-react";
import { IncomeExpenseChart } from "@/features/dashboard/components/income-expense-chart";
import { formatINR } from "@/features/finance/currency";
import { createInitialDemoLedgerState } from "@/features/finance/data/synthetic-indian-data";
import {
  calculateCategoryBreakdown,
  calculateMonthlyCashflowTrend,
  calculateSafeToSpend,
} from "@/features/finance/engine/safe-to-spend";
import { cn } from "@/lib/utils";

type ShowcaseTabId = "overview" | "accounts" | "expenses" | "bills";

const SHOWCASE_TABS: {
  id: ShowcaseTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "overview", label: "Financial Overview", icon: LayoutDashboard },
  { id: "accounts", label: "Accounts & Cards", icon: Landmark },
  { id: "expenses", label: "Spending Breakdown", icon: BarChart3 },
  { id: "bills", label: "Upcoming Commitments", icon: CalendarClock },
];

export function ProductShowcaseSection() {
  const [activeTab, setActiveTab] = useState<ShowcaseTabId>("overview");

  const ledger = useMemo(() => createInitialDemoLedgerState(), []);
  const breakdown = useMemo(() => calculateSafeToSpend(ledger), [ledger]);
  const cashflowTrend = useMemo(
    () => calculateMonthlyCashflowTrend(ledger),
    [ledger]
  );
  const categories = useMemo(
    () => calculateCategoryBreakdown(ledger, "2026-12"),
    [ledger]
  );

  return (
    <section className="bg-[#F7F9FC] py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#007A38]">
            Unified Financial Command Center
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.025em] text-[#041335] sm:text-4xl">
            Every account, bill, and rupee in one calm view.
          </h2>
          <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#64748B]">
            Stop piecing together bank balances, credit card statements, and UPI
            histories across half a dozen apps.
          </p>
        </div>

        {/* Minimalist Segmented Control */}
        <div className="mt-9 flex justify-center">
          <div
            role="tablist"
            aria-label="Dashboard Preview Views"
            className="inline-flex flex-wrap justify-center gap-1 rounded-xl bg-white p-1.5 shadow-2xs ring-1 ring-[#041335]/[0.07]"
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
                    "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-[13px] font-medium transition-all cursor-pointer",
                    selected
                      ? "bg-[#041335] text-white shadow-2xs"
                      : "text-[#64748B] hover:text-[#041335]"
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
        </div>

        {/* Elevated Product Canvas */}
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="mt-8 overflow-hidden rounded-2xl bg-white p-6 sm:p-8 shadow-[0_24px_60px_-22px_rgba(4,19,53,0.12)] ring-1 ring-[#041335]/[0.07]"
        >
          {activeTab === "overview" && (
            <div className="space-y-7">
              <div className="grid grid-cols-2 gap-6 border-b border-slate-100 pb-6 lg:grid-cols-4">
                <div>
                  <p className="text-xs font-medium text-[#007A38]">
                    Safe-to-Spend Balance
                  </p>
                  <p className="mt-1.5 font-mono-tabular text-2xl sm:text-3xl font-semibold text-[#007A38]">
                    {formatINR(breakdown.safeToSpendPaise)}
                  </p>
                  <p className="mt-1 text-xs text-[#64748B]">
                    {formatINR(breakdown.dailySpendingAllowancePaise, {
                      paiseDisplay: "never",
                    })}
                    /day before next salary
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium text-[#64748B]">
                    Combined Bank Balance
                  </p>
                  <p className="mt-1.5 font-mono-tabular text-2xl sm:text-3xl font-semibold text-[#041335]">
                    {formatINR(breakdown.combinedBankBalancePaise)}
                  </p>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Primary salary &amp; savings
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium text-[#64748B]">
                    Protected Savings
                  </p>
                  <p className="mt-1.5 font-mono-tabular text-2xl sm:text-3xl font-semibold text-[#041335]">
                    {formatINR(breakdown.protectedSavingsPaise)}
                  </p>
                  <p className="mt-1 text-xs text-[#007A38]">
                    +{formatINR(breakdown.remainingSavingsReservationPaise)} this
                    month
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium text-[#64748B]">
                    Upcoming Commitments
                  </p>
                  <p className="mt-1.5 font-mono-tabular text-2xl sm:text-3xl font-semibold text-[#041335]">
                    {formatINR(breakdown.remainingUnpaidObligationsPaise)}
                  </p>
                  <p className="mt-1 text-xs text-[#64748B]">
                    9 monthly bills set aside
                  </p>
                </div>
              </div>

              <IncomeExpenseChart data={cashflowTrend} borderless />
            </div>
          )}

          {activeTab === "accounts" && (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {ledger.accounts
                .filter((a) => a.accountType !== "cash_wallet")
                .map((acc) => (
                  <div
                    key={acc.id}
                    className="flex flex-col justify-between rounded-xl bg-[#F7F9FC] p-5"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-[#041335]">
                          {acc.institutionName}
                        </span>
                        {acc.isPrimarySalary && (
                          <span className="rounded-full bg-[#00B44C]/12 px-2.5 py-0.5 text-[11px] font-medium text-[#007A38]">
                            Salary Account
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-[#64748B]">
                        {acc.accountLabel} · {acc.maskedAccountNumber}
                      </p>
                    </div>
                    <p className="mt-6 font-mono-tabular text-2xl font-semibold text-[#041335]">
                      {formatINR(acc.balancePaise)}
                    </p>
                  </div>
                ))}

              {ledger.creditCards.map((cc) => {
                const due = cc.statementDuePaise + cc.unbilledSpendsPaise;
                return (
                  <div
                    key={cc.id}
                    className="flex flex-col justify-between rounded-xl bg-[#F7F9FC] p-5"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-[#041335]">
                          {cc.issuerName} {cc.cardName}
                        </span>
                        <span className="text-xs text-[#64748B]">
                          {cc.maskedCardNumber}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#64748B]">
                        Credit limit {formatINR(cc.creditLimitPaise)} · Excluded
                        from cash
                      </p>
                    </div>
                    <div className="mt-6 flex items-baseline justify-between">
                      <span className="text-xs text-[#64748B]">
                        Statement due
                      </span>
                      <span className="font-mono-tabular text-lg font-semibold text-[#041335]">
                        {formatINR(due)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === "expenses" && (
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-5 space-y-3">
                <h3 className="text-xl font-semibold text-[#041335]">
                  Clear visibility into needs versus discretionary habits.
                </h3>
                <p className="text-sm leading-relaxed text-[#64748B]">
                  Every UPI payment, card charge, and standing bill is organized
                  automatically—while transfers between your own accounts never
                  distort your monthly spending totals.
                </p>
              </div>

              <div className="lg:col-span-7 space-y-4">
                {categories.slice(0, 5).map((cat) => (
                  <div key={cat.category} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs sm:text-sm">
                      <span className="font-medium text-[#041335]">
                        {cat.label}
                      </span>
                      <span className="font-mono-tabular font-semibold text-[#041335]">
                        {formatINR(cat.amountPaise)}{" "}
                        <span className="font-normal text-[#64748B]">
                          ({cat.sharePercent.toFixed(0)}%)
                        </span>
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#F7F9FC]">
                      <div
                        style={{ width: `${Math.max(4, cat.sharePercent)}%` }}
                        className="h-full rounded-full bg-[#00B44C]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "bills" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {ledger.obligations.map((ob) => (
                <div
                  key={ob.id}
                  className="flex items-center justify-between rounded-xl bg-[#F7F9FC] px-4 py-3.5"
                >
                  <div className="min-w-0 pr-3">
                    <p className="truncate text-sm font-medium text-[#041335]">
                      {ob.title}
                    </p>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      Due {ob.dueDateIso}
                    </p>
                  </div>
                  <span className="font-mono-tabular text-sm font-semibold text-[#041335] shrink-0">
                    {formatINR(ob.allocatedPaise)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </motion.div>
      </div>
    </section>
  );
}
