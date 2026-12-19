"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Info,
  RotateCcw,
} from "lucide-react";
import { formatINR } from "@/features/finance/currency";
import {
  calculateLandingSimulation,
  DEFAULT_SIMULATOR_INPUTS,
  type LandingSimulatorInputs,
} from "@/features/finance/engine/landing-simulator";
import { cn } from "@/lib/utils";

interface SliderFieldConfig {
  key: keyof LandingSimulatorInputs;
  label: string;
  helper: string;
  min: number;
  max: number;
  step: number;
}

const SLIDER_FIELDS: SliderFieldConfig[] = [
  {
    key: "monthlySalaryRupees",
    label: "Monthly salary",
    helper: "Net salary credited into your primary account",
    min: 20_000,
    max: 400_000,
    step: 5_000,
  },
  {
    key: "existingSavingsRupees",
    label: "Existing savings",
    helper: "Held across accounts and 100% ring-fenced as protected reserves",
    min: 0,
    max: 500_000,
    step: 5_000,
  },
  {
    key: "essentialExpensesExclEmiRupees",
    label: "Monthly essential expenses",
    helper: "Rent, groceries, electricity, commute & bills (excluding EMIs)",
    min: 0,
    max: 250_000,
    step: 2_500,
  },
  {
    key: "emiObligationsRupees",
    label: "EMI obligations",
    helper: "Loan & credit card EMIs — tracked separately, never counted twice",
    min: 0,
    max: 150_000,
    step: 1_000,
  },
  {
    key: "monthlySavingsTargetRupees",
    label: "Monthly savings target",
    helper: "Additional wealth goal set aside before discretionary spend",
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

  const updateField = (key: keyof LandingSimulatorInputs, rawValue: number) => {
    const safeVal = Number.isFinite(rawValue) ? Math.max(0, rawValue) : 0;
    setInputs((prev) => ({ ...prev, [key]: safeVal }));
  };

  const handleReset = () => {
    setInputs(DEFAULT_SIMULATOR_INPUTS);
  };

  return (
    <section
      id="simulator"
      className="scroll-mt-20 border-b border-slate-200/75 bg-[#F6F8FA] py-20 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#007A38]">
              Interactive Safe-to-Spend Engine
            </p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-[#041335] sm:text-4xl">
              How much can you really spend?
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#64748B]">
              Adjust your income, reserves, non-EMI living costs, EMIs, and
              savings target. Every rupee updates instantaneously using our
              deterministic integer-paise engine.
            </p>
          </div>

          <button
            type="button"
            onClick={handleReset}
            data-testid="simulator-reset-btn"
            className="inline-flex h-9 items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-[#041335] shadow-2xs transition-colors hover:bg-slate-50 sm:self-auto cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#007A38]" />
            Reset Example
          </button>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left: Interactive Sliders & Numeric Inputs */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-7 shadow-2xs space-y-5">
            {SLIDER_FIELDS.map((field) => {
              const value = inputs[field.key];
              const sliderVal = Math.min(field.max, Math.max(field.min, value));

              return (
                <div key={field.key} className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <label
                        htmlFor={`sim-${field.key}`}
                        className="text-sm font-semibold text-[#041335]"
                      >
                        {field.label}
                      </label>
                      <p className="text-xs text-[#64748B]">{field.helper}</p>
                    </div>

                    <div className="flex items-center rounded-lg border border-slate-200 bg-[#F6F8FA] px-2.5 py-1 focus-within:border-[#007A38] focus-within:bg-white">
                      <span className="text-xs font-medium text-[#64748B] mr-1">
                        ₹
                      </span>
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
                        className="font-mono-tabular w-24 bg-transparent text-right text-sm font-semibold text-[#041335] focus:outline-none"
                      />
                    </div>
                  </div>

                  <input
                    type="range"
                    aria-label={`${field.label} slider`}
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    value={sliderVal}
                    onChange={(e) =>
                      updateField(field.key, Number(e.target.value))
                    }
                    className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-[#007A38]"
                  />
                </div>
              );
            })}

            <div className="flex items-start gap-2 rounded-xl border border-slate-200/80 bg-[#F6F8FA] px-3.5 py-2.5 text-xs text-[#64748B]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#007A38]" />
              <span>
                <strong className="text-[#041335]">
                  Anti-Double-Counting Guarantee:
                </strong>{" "}
                EMI obligations ({formatINR(result.emiObligationsPaise)}) and
                non-EMI essentials ({formatINR(result.essentialExclEmiPaise)})
                are summed once into{" "}
                <strong className="text-[#041335]">
                  {formatINR(result.totalCommitmentsPaise)}
                </strong>{" "}
                total monthly commitments, while existing savings are both added
                to combined balance and 100% ring-fenced.
              </span>
            </div>
          </div>

          {/* Right: Live Deterministic Result Panel */}
          <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-7 shadow-2xs">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                  Simulated Safe-to-Spend
                </span>
                {breakdown.isShortfall ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700 ring-1 ring-inset ring-red-600/20">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Projected Shortfall
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#00B44C]/10 px-2.5 py-0.5 text-xs font-semibold text-[#007A38] ring-1 ring-inset ring-[#007A38]/20">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Positive Cushion
                  </span>
                )}
              </div>

              <p
                data-testid="simulator-safe-to-spend"
                className={cn(
                  "mt-4 font-mono-tabular text-4xl sm:text-5xl font-bold tracking-tight",
                  breakdown.isShortfall ? "text-red-600" : "text-[#007A38]"
                )}
              >
                {formatINR(breakdown.safeToSpendPaise)}
              </p>

              <p className="mt-2 text-xs sm:text-sm text-[#64748B]">
                {breakdown.isShortfall ? (
                  <span className="font-medium text-red-700">
                    Commitments and savings target exceed monthly salary by{" "}
                    {formatINR(breakdown.shortfallAmountPaise)}. Reduce target
                    savings or discretionary commitments to protect reserves.
                  </span>
                ) : (
                  <>
                    Safe daily allowance of{" "}
                    <strong className="font-mono-tabular text-[#041335]">
                      {formatINR(breakdown.dailySpendingAllowancePaise, {
                        paiseDisplay: "never",
                      })}
                      /day
                    </strong>{" "}
                    across {breakdown.daysUntilNextSalary} days before next
                    payday.
                  </>
                )}
              </p>

              {/* Breakdown Ledger */}
              <div className="mt-6 space-y-2.5 border-t border-slate-100 pt-5 text-xs">
                <div className="flex items-center justify-between text-[#041335]">
                  <span>Combined Bank Balance (Salary + Savings)</span>
                  <span className="font-mono-tabular font-semibold">
                    {formatINR(breakdown.combinedBankBalancePaise)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#64748B]">
                  <span>− Protected Existing Savings</span>
                  <span className="font-mono-tabular">
                    −{formatINR(breakdown.protectedSavingsPaise)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#64748B]">
                  <span>− Non-EMI Essential Expenses</span>
                  <span className="font-mono-tabular">
                    −{formatINR(result.essentialExclEmiPaise)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#64748B]">
                  <span>
                    − Monthly EMIs ({result.emiToIncomePercent}% of salary)
                  </span>
                  <span className="font-mono-tabular">
                    −{formatINR(result.emiObligationsPaise)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#64748B]">
                  <span>− Monthly Savings Target</span>
                  <span className="font-mono-tabular">
                    −{formatINR(breakdown.remainingSavingsReservationPaise)}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-8 border-t border-slate-100 pt-5">
              <Link
                href="/dashboard"
                className="group flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#041335] px-4 text-sm font-medium text-white transition-colors hover:bg-[#0a2158]"
              >
                <span>Open Full Multi-Bank Dashboard</span>
                <ArrowRight className="h-4 w-4 text-[#00B44C] transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
