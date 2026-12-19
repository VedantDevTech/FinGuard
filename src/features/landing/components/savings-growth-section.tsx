"use client";

import React, { useState } from "react";
import { Lock, TrendingUp } from "lucide-react";
import { formatINR, rupeesToPaise } from "@/features/finance/currency";
import { cn } from "@/lib/utils";

const MONTHLY_OPTIONS = [10_000, 20_000, 35_000] as const;

export function SavingsGrowthSection() {
  const [monthlySaveRupees, setMonthlySaveRupees] = useState<number>(10_000);
  const baseEmergencyRupees = 50_000;

  const milestones = [
    {
      horizon: "Today",
      totalRupees: baseEmergencyRupees,
      note: "Protected reserve",
    },
    {
      horizon: "6 Months",
      totalRupees: baseEmergencyRupees + monthlySaveRupees * 6,
      note: `+${formatINR(rupeesToPaise(monthlySaveRupees * 6))} added`,
    },
    {
      horizon: "12 Months",
      totalRupees: baseEmergencyRupees + monthlySaveRupees * 12,
      note: `+${formatINR(rupeesToPaise(monthlySaveRupees * 12))} added`,
    },
    {
      horizon: "24 Months",
      totalRupees: baseEmergencyRupees + monthlySaveRupees * 24,
      note: `+${formatINR(rupeesToPaise(monthlySaveRupees * 24))} added`,
    },
  ];

  const maxTotal = milestones[milestones.length - 1]!.totalRupees;

  return (
    <section className="bg-white py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          {/* Left Interactive Savings Discipline Visual */}
          <div className="order-2 lg:order-1 lg:col-span-7 rounded-2xl bg-[#F7F9FC] p-6 sm:p-8 ring-1 ring-[#041335]/[0.06]">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200/75 pb-5">
              <div>
                <p className="text-xs font-medium text-[#64748B]">
                  Disciplined Cash Reserve Projection
                </p>
                <p className="mt-1 text-base font-semibold text-[#041335]">
                  Starting from ₹50,000 protected savings
                </p>
              </div>

              <div className="inline-flex rounded-xl bg-white p-1 ring-1 ring-slate-200/80 self-start sm:self-auto">
                {MONTHLY_OPTIONS.map((amt) => {
                  const active = monthlySaveRupees === amt;
                  return (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setMonthlySaveRupees(amt)}
                      className={cn(
                        "rounded-lg px-3 py-1.5 font-mono-tabular text-xs font-medium transition-colors cursor-pointer",
                        active
                          ? "bg-[#041335] text-white"
                          : "text-[#64748B] hover:text-[#041335]"
                      )}
                    >
                      {formatINR(rupeesToPaise(amt))}/mo
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-6 space-y-4">
              {milestones.map((m, idx) => {
                const widthPct = Math.max(12, (m.totalRupees / maxTotal) * 100);
                return (
                  <div key={m.horizon} className="space-y-1.5">
                    <div className="flex items-baseline justify-between text-xs sm:text-sm">
                      <span className="font-medium text-[#041335]">
                        {m.horizon}{" "}
                        <span className="ml-1.5 text-xs font-normal text-[#64748B]">
                          {m.note}
                        </span>
                      </span>
                      <span className="font-mono-tabular font-semibold text-[#041335]">
                        {formatINR(rupeesToPaise(m.totalRupees))}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-white">
                      <div
                        style={{ width: `${widthPct}%` }}
                        className={cn(
                          "h-full rounded-full transition-all duration-300",
                          idx === milestones.length - 1
                            ? "bg-[#00B44C]"
                            : "bg-[#041335]"
                        )}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <p className="mt-5 text-[11px] text-[#64748B]">
              Pure principal savings accumulation shown—excluding bank interest
              or market assumptions.
            </p>
          </div>

          {/* Right Editorial Copy */}
          <div className="order-1 lg:order-2 lg:col-span-5">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#007A38]">
              Savings &amp; Financial Growth
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.025em] text-[#041335] sm:text-4xl">
              Protect your savings before lifestyle creep begins.
            </h2>
            <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#64748B]">
              Most people save whatever happens to be left at the end of the
              month. FinGuard flips the equation—ring-fencing your emergency
              fund and monthly savings goal on day one so consistent wealth
              habits become automatic.
            </p>

            <div className="mt-7 space-y-4">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F7F9FC] text-[#007A38]">
                  <Lock className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#041335]">
                    Untouched emergency cushion
                  </p>
                  <p className="mt-0.5 text-xs sm:text-sm text-[#64748B]">
                    Existing reserves across secondary accounts stay excluded
                    from your daily spending number.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F7F9FC] text-[#007A38]">
                  <TrendingUp className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#041335]">
                    Intentional goal planning
                  </p>
                  <p className="mt-0.5 text-xs sm:text-sm text-[#64748B]">
                    Plan ahead for annual insurance, travel, or milestone
                    purchases without relying on high-interest credit.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
