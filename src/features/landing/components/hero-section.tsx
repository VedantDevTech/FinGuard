"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  Lock,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { formatINR } from "@/features/finance/currency";
import { createInitialDemoLedgerState } from "@/features/finance/data/synthetic-indian-data";
import { calculateSafeToSpend } from "@/features/finance/engine/safe-to-spend";
import { cn } from "@/lib/utils";

export function HeroSection() {
  const baselineBreakdown = useMemo(
    () => calculateSafeToSpend(createInitialDemoLedgerState()),
    []
  );

  // Progressive calculation step (0..4)
  const [activeStep, setActiveStep] = useState(0);
  const [replayKey, setReplayKey] = useState(0);

  useEffect(() => {
    setActiveStep(0);
    const timers = [
      window.setTimeout(() => setActiveStep(1), 350),
      window.setTimeout(() => setActiveStep(2), 750),
      window.setTimeout(() => setActiveStep(3), 1150),
      window.setTimeout(() => setActiveStep(4), 1550),
    ];
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [replayKey]);

  // Progressive running balance in paise as each guardrail locks in
  const progressiveBalancePaise = useMemo(() => {
    let current = baselineBreakdown.combinedBankBalancePaise; // ₹1,50,000
    if (activeStep >= 1) current -= baselineBreakdown.protectedSavingsPaise; // -₹50,000 -> ₹1,00,000
    if (activeStep >= 2)
      current -= baselineBreakdown.remainingUnpaidObligationsPaise; // -₹70,000 -> ₹30,000
    if (activeStep >= 3)
      current -= baselineBreakdown.remainingSavingsReservationPaise; // -₹10,000 -> ₹20,000
    return current;
  }, [activeStep, baselineBreakdown]);

  const waterfallRows = [
    {
      stepIndex: 0,
      label: "Combined balance",
      sublabel: "3 bank accounts consolidated",
      amountPaise: baselineBreakdown.combinedBankBalancePaise,
      isDeduction: false,
    },
    {
      stepIndex: 1,
      label: "Protected savings",
      sublabel: "Emergency reserve ring-fenced",
      amountPaise: baselineBreakdown.protectedSavingsPaise,
      isDeduction: true,
    },
    {
      stepIndex: 2,
      label: "Monthly commitments",
      sublabel: "Rent, EMIs, utilities & card due",
      amountPaise: baselineBreakdown.remainingUnpaidObligationsPaise,
      isDeduction: true,
    },
    {
      stepIndex: 3,
      label: "New savings goal",
      sublabel: "Current cycle wealth target",
      amountPaise: baselineBreakdown.remainingSavingsReservationPaise,
      isDeduction: true,
    },
  ];

  return (
    <section className="relative overflow-hidden border-b border-slate-200/75 bg-white pt-10 pb-20 sm:pt-16 sm:pb-28">
      {/* Subtle Mathematical Grid & Restrained Flowing Cashflow Line */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#04133508_1px,transparent_1px),linear-gradient(to_bottom,#04133508_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_75%_65%_at_50%_35%,#000_55%,transparent_100%)]"
      />
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 420"
        fill="none"
        className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 w-[1440px] max-w-none opacity-45"
      >
        <motion.path
          d="M-40 320 C 260 310, 420 140, 740 190 C 1020 235, 1180 85, 1480 95"
          stroke="#00B44C"
          strokeOpacity="0.22"
          strokeWidth="1.5"
          strokeDasharray="6 6"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.8, ease: "easeOut" }}
        />
      </svg>

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
          {/* Left Column: Brand Copy & CTAs */}
          <div className="lg:col-span-6 max-w-2xl">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
              className="inline-flex items-center gap-2 rounded-full border border-slate-200/90 bg-[#F6F8FA] px-3 py-1 text-xs font-medium text-[#041335]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#007A38]" />
              <span>Powered by Google Gemini</span>
              <span className="h-1 w-1 rounded-full bg-[#00B44C]" />
              <span className="text-[#64748B]">Safe-to-Spend Engine</span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.05 }}
              className="mt-6 text-4xl font-semibold tracking-[-0.03em] text-[#041335] sm:text-5xl lg:text-[54px] lg:leading-[1.08]"
            >
              Your bank balance{" "}
              <span className="block mt-1">
                isn&apos;t your{" "}
                <span className="relative inline-block text-[#007A38]">
                  spending balance.
                  <span
                    aria-hidden="true"
                    className="absolute left-0 -bottom-1 h-[3px] w-full rounded-full bg-[#00B44C]/55"
                  />
                </span>
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.1 }}
              className="mt-6 max-w-xl text-base leading-relaxed text-[#64748B] sm:text-[17px]"
            >
              Bring your accounts, cards, bills and savings together. Discover
              what you can safely spend before your next payday with your AI
              financial guardian.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.15 }}
              className="mt-8 flex flex-wrap items-center gap-3.5"
            >
              <Link
                href="/dashboard"
                className="group inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#041335] px-5 text-sm font-medium text-white shadow-sm transition-all hover:bg-[#0a2158] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007A38]/40"
              >
                <span>Explore Live Demo</span>
                <ArrowRight className="h-4 w-4 text-[#00B44C] transition-transform group-hover:translate-x-0.5" />
              </Link>

              <a
                href="#how-it-works"
                className="inline-flex h-11 items-center justify-center rounded-lg border border-slate-200 bg-white px-5 text-sm font-medium text-[#041335] transition-colors hover:border-slate-300 hover:bg-[#F6F8FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007A38]/40"
              >
                See How It Works
              </a>
            </motion.div>

            {/* Key Architectural Facts Strip */}
            <div className="mt-10 grid grid-cols-1 gap-3 border-t border-slate-200/80 pt-6 sm:grid-cols-3 sm:gap-4 max-w-lg">
              <div className="flex items-baseline justify-between sm:block">
                <p className="font-mono-tabular text-sm font-semibold text-[#041335]">
                  Integer Paise
                </p>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  Zero float rounding drift
                </p>
              </div>
              <div className="flex items-baseline justify-between sm:block">
                <p className="font-mono-tabular text-sm font-semibold text-[#041335]">
                  Virtual Locks
                </p>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  Never blocks real cash
                </p>
              </div>
              <div className="flex items-baseline justify-between sm:block">
                <p className="font-mono-tabular text-sm font-semibold text-[#041335]">
                  Zero Hallucination
                </p>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  Deterministic AI math
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Interactive Product Preview + Floating Notifications */}
          <div className="lg:col-span-6 relative">
            {/* Floating Notification Chips (Responsive: inline grid on mobile, floating badges on xl) */}
            <div className="mb-3 flex flex-wrap gap-2 sm:mb-4 lg:justify-end">
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.25 }}
                className="inline-flex items-center gap-2 rounded-full border border-emerald-200/90 bg-white px-3 py-1.5 text-xs shadow-[0_2px_10px_rgba(4,19,53,0.06)]"
              >
                <span className="h-2 w-2 rounded-full bg-[#00B44C]" />
                <span className="font-medium text-[#041335]">
                  Salary credited
                </span>
                <span className="font-mono-tabular font-semibold text-[#007A38]">
                  +₹1,00,000
                </span>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.4 }}
                className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs shadow-[0_2px_10px_rgba(4,19,53,0.06)]"
              >
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                <span className="font-medium text-[#041335]">Rent reserved</span>
                <span className="font-mono-tabular font-semibold text-[#041335]">
                  ₹25,000
                </span>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.55 }}
                className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs shadow-[0_2px_10px_rgba(4,19,53,0.06)]"
              >
                <Lock className="h-3 w-3 text-[#007A38]" />
                <span className="font-medium text-[#041335]">
                  Savings protected
                </span>
                <span className="font-mono-tabular font-semibold text-[#007A38]">
                  ₹10,000
                </span>
              </motion.div>
            </div>

            {/* Main Live Safe-to-Spend Product Card */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.15 }}
              className="rounded-2xl border border-slate-200/95 bg-white p-5 sm:p-6 shadow-[0_16px_40px_-12px_rgba(4,19,53,0.10)]"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                      Live Guardrail Calculation
                    </span>
                    <span className="inline-flex items-center gap-1 rounded bg-[#F6F8FA] px-2 py-0.5 text-[10px] font-medium text-[#041335] ring-1 ring-inset ring-slate-200">
                      Dec 2026 Cycle
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    Click any step or replay to inspect progressive deductions
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setReplayKey((k) => k + 1)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-[#F6F8FA] px-2.5 py-1.5 text-xs font-medium text-[#041335] transition-colors hover:bg-slate-200/60 cursor-pointer"
                  title="Replay progressive Safe-to-Spend calculation"
                >
                  <RotateCcw className="h-3 w-3 text-[#007A38]" />
                  <span>Replay</span>
                </button>
              </div>

              {/* Waterfall Rows */}
              <div className="mt-4 space-y-2">
                {waterfallRows.map((row) => {
                  const isApplied = activeStep >= row.stepIndex;
                  return (
                    <button
                      key={row.label}
                      type="button"
                      onClick={() => setActiveStep(row.stepIndex)}
                      className={cn(
                        "flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-all cursor-pointer",
                        isApplied
                          ? "border-slate-200/90 bg-[#F6F8FA]/70 opacity-100"
                          : "border-slate-100 bg-white opacity-45"
                      )}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={cn(
                            "flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-semibold",
                            !row.isDeduction
                              ? "bg-[#041335] text-white"
                              : isApplied
                                ? "bg-emerald-50 text-[#007A38] ring-1 ring-inset ring-[#00B44C]/30"
                                : "bg-slate-100 text-slate-400"
                          )}
                        >
                          {row.isDeduction ? "−" : "+"}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-medium text-[#041335]">
                            {row.label}
                          </p>
                          <p className="truncate text-[11px] text-[#64748B]">
                            {row.sublabel}
                          </p>
                        </div>
                      </div>

                      <span
                        className={cn(
                          "font-mono-tabular text-sm font-semibold shrink-0",
                          row.isDeduction ? "text-[#334155]" : "text-[#041335]"
                        )}
                      >
                        {row.isDeduction
                          ? `−${formatINR(row.amountPaise)}`
                          : formatINR(row.amountPaise)}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Resulting Safe-to-Spend Highlight Box */}
              <div className="mt-4 rounded-xl border border-[#00B44C]/35 bg-[#00B44C]/[0.06] p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#007A38]" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#041335]">
                      Safe to spend
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#007A38]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {activeStep >= 3
                      ? "All obligations ring-fenced"
                      : "Reserving commitments..."}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
                  <span
                    data-testid="hero-safe-to-spend"
                    className="font-mono-tabular text-3xl sm:text-4xl font-bold tracking-tight text-[#007A38] transition-all duration-300"
                  >
                    {formatINR(progressiveBalancePaise)}
                  </span>

                  <span className="font-mono-tabular text-xs font-medium text-[#041335]">
                    {formatINR(baselineBreakdown.dailySpendingAllowancePaise, {
                      paiseDisplay: "never",
                    })}
                    /day · {baselineBreakdown.daysUntilNextSalary} days to salary
                  </span>
                </div>

                {/* Proportional Visual Bar */}
                <div className="mt-3 flex h-2 w-full overflow-hidden rounded-full bg-white ring-1 ring-inset ring-slate-200/80">
                  <div
                    style={{ width: "33.3%" }}
                    className="bg-[#041335] transition-all duration-500"
                    title="Protected Savings: ₹50,000"
                  />
                  <div
                    style={{ width: activeStep >= 2 ? "46.7%" : "0%" }}
                    className="bg-slate-400 transition-all duration-500"
                    title="Monthly Commitments: ₹70,000"
                  />
                  <div
                    style={{ width: activeStep >= 3 ? "6.7%" : "0%" }}
                    className="bg-teal-500 transition-all duration-500"
                    title="New Savings Goal: ₹10,000"
                  />
                  <div
                    style={{ width: "13.3%" }}
                    className="bg-[#00B44C] transition-all duration-500"
                    title="Safe to Spend: ₹20,000"
                  />
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}
