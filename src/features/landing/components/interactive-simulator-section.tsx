"use client";

import React, { useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import { formatINR } from "@/features/finance/currency";
import {
  calculateLandingSimulation,
  DEFAULT_SIMULATOR_INPUTS,
  type LandingSimulatorInputs,
} from "@/features/finance/engine/landing-simulator";
import { cn } from "@/lib/utils";

interface PlannerField {
  key: keyof LandingSimulatorInputs;
  label: string;
  min: number;
  max: number;
  step: number;
}

const PLANNER_FIELDS: PlannerField[] = [
  {
    key: "monthlySalaryRupees",
    label: "Monthly net income",
    min: 25_000,
    max: 400_000,
    step: 5_000,
  },
  {
    key: "existingSavingsRupees",
    label: "Protected existing savings",
    min: 0,
    max: 500_000,
    step: 5_000,
  },
  {
    key: "essentialExpensesExclEmiRupees",
    label: "Monthly living bills (rent, utilities, groceries)",
    min: 0,
    max: 250_000,
    step: 2_500,
  },
  {
    key: "emiObligationsRupees",
    label: "Monthly loan & card EMIs",
    min: 0,
    max: 150_000,
    step: 1_000,
  },
  {
    key: "monthlySavingsTargetRupees",
    label: "Monthly savings goal",
    min: 0,
    max: 150_000,
    step: 1_000,
  },
];

export function InteractiveSimulatorSection() {
  const [inputs, setInputs] = useState<LandingSimulatorInputs>(
    DEFAULT_SIMULATOR_INPUTS
  );

  const result = useMemo(() => calculateLandingSimulation(inputs), [inputs]);
  const { breakdown } = result;

  const updateField = (key: keyof LandingSimulatorInputs, val: number) => {
    setInputs((prev) => ({
      ...prev,
      [key]: Number.isFinite(val) ? Math.max(0, val) : 0,
    }));
  };

  const positiveSafe = Math.max(0, breakdown.safeToSpendPaise);
  const totalPool =
    breakdown.protectedSavingsPaise +
    result.totalCommitmentsPaise +
    breakdown.remainingSavingsReservationPaise +
    positiveSafe;

  const pct = (part: number) =>
    totalPool > 0 ? Math.max(0, (part / totalPool) * 100) : 0;

  return (
    <section className="bg-[#F7F9FC] py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-center">
          {/* Left: Clear Explanation of Safe-to-Spend */}
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#007A38]">
              Safe-to-Spend Intelligence
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.025em] text-[#041335] sm:text-4xl">
              Know what you can truly afford before you spend.
            </h2>
            <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#64748B]">
              A ₹1,50,000 combined balance feels comfortable—until ₹50,000 is
              your emergency reserve, ₹70,000 is spoken for by rent, bills, and
              EMIs, and ₹10,000 is meant for this month&apos;s savings.
            </p>
            <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#64748B]">
              FinGuard sets those priorities aside on paper first, revealing the{" "}
              <strong className="font-semibold text-[#041335]">₹20,000</strong>{" "}
              you can spend guilt-free without ever locking or moving your bank
              funds.
            </p>

            {/* Proportional Breakdown Legend */}
            <div className="mt-8 space-y-3 border-t border-slate-200/80 pt-6 text-xs">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[#334155]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#041335]" />
                  Protected savings
                </span>
                <span className="font-mono-tabular font-semibold text-[#041335]">
                  {formatINR(breakdown.protectedSavingsPaise)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[#334155]">
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-400" />
                  Bills &amp; EMIs
                </span>
                <span className="font-mono-tabular font-semibold text-[#041335]">
                  {formatINR(result.totalCommitmentsPaise)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[#334155]">
                  <span className="h-2.5 w-2.5 rounded-full bg-teal-500" />
                  Monthly savings goal
                </span>
                <span className="font-mono-tabular font-semibold text-[#041335]">
                  {formatINR(breakdown.remainingSavingsReservationPaise)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 font-medium text-[#007A38]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#00B44C]" />
                  Safe to spend
                </span>
                <span className="font-mono-tabular font-semibold text-[#007A38]">
                  {formatINR(breakdown.safeToSpendPaise)}
                </span>
              </div>
            </div>
          </div>

          {/* Right: Interactive Safe-to-Spend Calculator */}
          <div className="lg:col-span-7 rounded-2xl bg-white p-6 sm:p-8 shadow-[0_20px_50px_-22px_rgba(4,19,53,0.10)] ring-1 ring-[#041335]/[0.07]">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-5">
              <div>
                <p className="text-xs font-medium text-[#64748B]">
                  Your Monthly Safe-to-Spend
                </p>
                <p
                  data-testid="simulator-safe-to-spend"
                  className={cn(
                    "mt-1 font-mono-tabular text-3xl sm:text-4xl font-semibold tracking-tight",
                    breakdown.isShortfall ? "text-red-600" : "text-[#007A38]"
                  )}
                >
                  {formatINR(breakdown.safeToSpendPaise)}
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  {breakdown.isShortfall
                    ? `Shortfall of ${formatINR(breakdown.shortfallAmountPaise)} — monthly commitments exceed income`
                    : `Comfortably ${formatINR(breakdown.dailySpendingAllowancePaise, { paiseDisplay: "never" })}/day across ${breakdown.daysUntilNextSalary} days`}
                </p>
              </div>

              <button
                type="button"
                data-testid="simulator-reset-btn"
                onClick={() => setInputs(DEFAULT_SIMULATOR_INPUTS)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#F7F9FC] px-3 py-1.5 text-xs font-medium text-[#334155] transition-colors hover:bg-slate-200/70 hover:text-[#041335] cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            </div>

            {/* Proportional Bar */}
            <div className="mt-5 flex h-2.5 w-full overflow-hidden rounded-full bg-[#F7F9FC]">
              <div
                style={{ width: `${pct(breakdown.protectedSavingsPaise)}%` }}
                className="bg-[#041335] transition-all duration-300"
              />
              <div
                style={{ width: `${pct(result.totalCommitmentsPaise)}%` }}
                className="bg-slate-400 transition-all duration-300"
              />
              <div
                style={{
                  width: `${pct(breakdown.remainingSavingsReservationPaise)}%`,
                }}
                className="bg-teal-500 transition-all duration-300"
              />
              <div
                style={{ width: `${pct(positiveSafe)}%` }}
                className="bg-[#00B44C] transition-all duration-300"
              />
            </div>

            {/* Clean Slider Controls */}
            <div className="mt-6 space-y-4">
              {PLANNER_FIELDS.map((field) => {
                const value = inputs[field.key];
                const clamped = Math.min(field.max, Math.max(field.min, value));
                return (
                  <div key={field.key} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs sm:text-[13px]">
                      <label
                        htmlFor={`sim-${field.key}`}
                        className="font-medium text-[#041335]"
                      >
                        {field.label}
                      </label>
                      <div className="flex items-center rounded-md bg-[#F7F9FC] px-2 py-0.5">
                        <span className="text-xs text-[#64748B] mr-0.5">₹</span>
                        <input
                          id={`sim-${field.key}`}
                          type="number"
                          min={0}
                          max={10_000_000}
                          step={500}
                          value={value}
                          onChange={(e) =>
                            updateField(field.key, Number(e.target.value))
                          }
                          className="font-mono-tabular w-20 bg-transparent text-right text-xs font-semibold text-[#041335] focus:outline-none"
                        />
                      </div>
                    </div>
                    <input
                      type="range"
                      aria-label={field.label}
                      min={field.min}
                      max={field.max}
                      step={field.step}
                      value={clamped}
                      onChange={(e) =>
                        updateField(field.key, Number(e.target.value))
                      }
                      className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-[#007A38]"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
