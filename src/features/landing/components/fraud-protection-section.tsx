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

type ReviewStatus = "pending" | "approved" | "flagged";

const SIGNALS = [
  {
    icon: Clock,
    title: "Unusual hour · 02:14 AM",
    detail: "Outside your normal 07:30 AM – 11:15 PM spending window",
  },
  {
    icon: Store,
    title: "First-time merchant",
    detail: "No prior payments to GlobalTech Digital Hub across your accounts",
  },
  {
    icon: TrendingUp,
    title: "Elevated amount · ₹12,500",
    detail: "Nearly 4× higher than your typical single debit payment",
  },
];

export function FraudProtectionSection() {
  const [status, setStatus] = useState<ReviewStatus>("pending");

  return (
    <section className="relative overflow-hidden bg-[#041335] py-20 sm:py-28 text-white">
      {/* Restrained Ambient Emerald Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 right-1/4 h-96 w-96 rounded-full bg-[#00B44C]/[0.09] blur-3xl"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          {/* Left Copy */}
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#00B44C]">
              Proactive Risk Protection
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.025em] text-white sm:text-4xl">
              Catch unusual activity the moment it stands out.
            </h2>
            <p className="mt-4 text-sm sm:text-base leading-relaxed text-slate-300">
              Important warnings get buried when spending is split across half a
              dozen apps. FinGuard highlights late-night charges, duplicate
              debits, and unfamiliar merchants with plain-English context—so you
              decide what belongs.
            </p>

            <div className="mt-8 space-y-3 border-t border-white/10 pt-6 text-sm text-slate-300">
              <p className="flex items-center gap-2.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#00B44C]" />
                Clear reasons behind every attention alert
              </p>
              <p className="flex items-center gap-2.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#00B44C]" />
                One-tap confirmation for legitimate purchases
              </p>
              <p className="flex items-center gap-2.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#00B44C]" />
                Unified monitoring across UPI and cards
              </p>
            </div>
          </div>

          {/* Right Interactive Transaction Review Card */}
          <div className="lg:col-span-7">
            <div className="rounded-2xl bg-white/[0.05] p-6 sm:p-8 ring-1 ring-white/12 backdrop-blur-xs">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div className="flex items-center gap-2 text-xs font-medium text-amber-300">
                  <ShieldAlert className="h-4 w-4" />
                  <span>Attention Recommended</span>
                </div>
                {status !== "pending" && (
                  <button
                    type="button"
                    onClick={() => setStatus("pending")}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#00B44C] hover:underline cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-baseline sm:justify-between">
                <div>
                  <p className="text-lg font-semibold text-white">
                    GlobalTech Digital Hub
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Today, 02:14 AM · HDFC Primary •••• 4821
                  </p>
                </div>
                <p className="font-mono-tabular text-2xl sm:text-3xl font-semibold text-white">
                  ₹12,500
                </p>
              </div>

              <div className="mt-6 space-y-3">
                {SIGNALS.map((sig) => {
                  const Icon = sig.icon;
                  return (
                    <div
                      key={sig.title}
                      className="flex items-start gap-3.5 rounded-xl bg-white/[0.04] px-4 py-3"
                    >
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#00B44C]" />
                      <div>
                        <p className="text-sm font-medium text-white">
                          {sig.title}
                        </p>
                        <p className="text-xs text-slate-400">{sig.detail}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-6 border-t border-white/10 pt-5">
                {status === "pending" ? (
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-xs text-slate-300">
                      Do you recognize this ₹12,500 payment?
                    </span>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setStatus("approved")}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#00B44C] px-4 text-xs font-semibold text-[#041335] transition-colors hover:bg-[#22c968] cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Yes, Approve</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setStatus("flagged")}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white/10 px-4 text-xs font-semibold text-white transition-colors hover:bg-white/18 cursor-pointer"
                      >
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-300" />
                        <span>Flag Payment</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    className={cn(
                      "rounded-xl px-4 py-3 text-xs font-medium",
                      status === "approved"
                        ? "bg-[#00B44C]/18 text-emerald-100"
                        : "bg-amber-400/15 text-amber-100"
                    )}
                  >
                    {status === "approved"
                      ? "Marked as recognized — merchant added to your familiar payees."
                      : "Marked for immediate review — ready for your bank dispute checklist."}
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
