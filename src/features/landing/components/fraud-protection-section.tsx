"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  RotateCcw,
  ShieldAlert,
  Store,
  TrendingUp,
} from "lucide-react";
import { cn } from "@/lib/utils";

type SimulatedReviewState = "pending_review" | "confirmed_safe" | "flagged_suspicious";

const RISK_INDICATORS = [
  {
    icon: Clock,
    label: "02:14 AM transaction hour",
    detail: "Outside your historical 07:30 AM – 11:15 PM payment window",
    weight: "+28 pts",
  },
  {
    icon: Store,
    label: "New merchant beneficiary",
    detail: "First-time payment to 'GlobalTech Digital Hub' across 90-day ledger",
    weight: "+26 pts",
  },
  {
    icon: TrendingUp,
    label: "Unusual transaction amount (₹12,500)",
    detail: "3.9× higher than your median single UPI/debit spend (₹3,200)",
    weight: "+24 pts",
  },
];

export function FraudProtectionSection() {
  const [reviewState, setReviewState] =
    useState<SimulatedReviewState>("pending_review");

  return (
    <section className="relative overflow-hidden bg-[#041335] py-20 sm:py-28 text-white">
      {/* Subtle Emerald Radial Accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 right-1/4 h-96 w-96 rounded-full bg-[#00B44C]/10 blur-3xl"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          {/* Left Copy */}
          <div className="lg:col-span-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#00B44C]/35 bg-[#00B44C]/10 px-3 py-1 text-xs font-semibold text-[#34D399]">
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>Explainable Risk Intelligence</span>
            </div>

            <h2 className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              Spot unusual payments before small leaks become losses.
            </h2>

            <p className="mt-4 text-sm sm:text-base leading-relaxed text-slate-300">
              Fragmented bank SMS alerts make nocturnal charges, duplicate UPI
              debits, and unfamiliar merchants easy to miss. FinGuard surfaces
              transparent risk factors so you stay in control—treating anomalies
              as review signals rather than opaque false alarms.
            </p>

            <ul className="mt-6 space-y-3 text-xs sm:text-sm text-slate-300">
              <li className="flex items-center gap-2.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#00B44C]" />
                Clear point-by-point explanation for every flagged transaction
              </li>
              <li className="flex items-center gap-2.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#00B44C]" />
                Human-in-the-loop confirmation—never auto-labels legitimate spend
                as fraud
              </li>
              <li className="flex items-center gap-2.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#00B44C]" />
                Unified visibility across UPI, debit cards, and credit cards
              </li>
            </ul>
          </div>

          {/* Right Interactive Simulated Review Card */}
          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-white/12 bg-white/[0.04] p-5 sm:p-7 backdrop-blur-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-white/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-200">
                    Simulated Scenario
                  </span>
                  <span className="text-xs text-slate-400">
                    Interactive Anomaly Review
                  </span>
                </div>

                {reviewState !== "pending_review" && (
                  <button
                    type="button"
                    onClick={() => setReviewState("pending_review")}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#34D399] hover:underline cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset Scenario
                  </button>
                )}
              </div>

              {/* Transaction Summary Header */}
              <div className="mt-5 flex flex-col gap-3 rounded-xl border border-white/12 bg-[#071c4a] p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-base font-semibold text-white">
                      GlobalTech Digital Hub
                    </p>
                    <span className="rounded bg-amber-400/15 px-2 py-0.5 text-[11px] font-medium text-amber-300 ring-1 ring-inset ring-amber-400/30">
                      New merchant
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-300">
                    Today, 02:14 AM IST · Card / UPI Mandate · HDFC •••• 4821
                  </p>
                </div>

                <div className="sm:text-right">
                  <p className="font-mono-tabular text-2xl font-bold text-white">
                    ₹12,500
                  </p>
                  <p className="text-[11px] font-medium text-amber-300">
                    Risk Score: 78 / 100
                  </p>
                </div>
              </div>

              {/* Individual Explainable Risk Indicators */}
              <div className="mt-4 space-y-2.5">
                {RISK_INDICATORS.map((ind) => {
                  const Icon = ind.icon;
                  return (
                    <div
                      key={ind.label}
                      className="flex items-start justify-between gap-3 rounded-xl border border-white/8 bg-white/[0.03] px-4 py-3"
                    >
                      <div className="flex items-start gap-3">
                        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#00B44C]" />
                        <div>
                          <p className="text-xs sm:text-[13px] font-semibold text-white">
                            {ind.label}
                          </p>
                          <p className="text-xs text-slate-400">{ind.detail}</p>
                        </div>
                      </div>
                      <span className="font-mono-tabular shrink-0 rounded bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                        {ind.weight}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Interactive User Decision Controls */}
              <div className="mt-5 pt-4 border-t border-white/10">
                {reviewState === "pending_review" ? (
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs text-slate-300">
                      Did you authorize this ₹12,500 payment at 02:14 AM?
                    </p>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setReviewState("confirmed_safe")}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#00B44C] px-3.5 text-xs font-semibold text-[#041335] transition-colors hover:bg-[#34D399] cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Confirm My Payment
                      </button>
                      <button
                        type="button"
                        onClick={() => setReviewState("flagged_suspicious")}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-400/40 bg-red-500/15 px-3.5 text-xs font-semibold text-red-200 transition-colors hover:bg-red-500/25 cursor-pointer"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Mark Suspicious
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    className={cn(
                      "flex items-center justify-between rounded-xl border px-4 py-3 text-xs",
                      reviewState === "confirmed_safe"
                        ? "border-[#00B44C]/40 bg-[#00B44C]/15 text-emerald-100"
                        : "border-red-400/40 bg-red-500/15 text-red-100"
                    )}
                  >
                    <span>
                      {reviewState === "confirmed_safe"
                        ? "✓ Confirmed legitimate in simulation — merchant added to your trusted baseline and ₹12,500 deducted from Safe-to-Spend."
                        : "⚠ Marked suspicious in simulation — highlighted for immediate bank dispute & card-control checklist."}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
