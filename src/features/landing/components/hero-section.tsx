"use client";

import React, { useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Building2, Coffee, Sparkles, Zap } from "lucide-react";
import { useAuth } from "@/features/auth/auth-context";
import { formatINR } from "@/features/finance/currency";
import { createInitialDemoLedgerState } from "@/features/finance/data/synthetic-indian-data";
import { calculateSafeToSpend } from "@/features/finance/engine/safe-to-spend";

export function HeroSection() {
  const { user } = useAuth();
  const breakdown = useMemo(
    () => calculateSafeToSpend(createInitialDemoLedgerState()),
    []
  );

  const ctaHref = user
    ? user.emailVerified
      ? "/dashboard"
      : "/verify-email"
    : "/signup";
  const ctaLabel = user ? "Open Dashboard" : "Get Started";

  return (
    <section className="relative overflow-hidden bg-white pt-8 pb-16 sm:pt-12 sm:pb-24 lg:pt-14 lg:pb-24">
      {/* Subtle Ambient Emerald Lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0 -z-0 h-[560px] w-[720px] translate-x-1/6 -translate-y-1/6 bg-[radial-gradient(ellipse_at_center,rgba(0,180,76,0.085),transparent_70%)]"
      />

      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left Column: Clean Editorial Headline & Single CTA */}
          <div className="lg:col-span-5 max-w-xl">
            <motion.div
              initial={{ opacity: 1, y: 0 }}
              animate={{ opacity: 1, y: 0 }}
              className="inline-flex items-center gap-2 text-xs font-medium text-[#64748B]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#007A38]" />
              <span>Powered by Google Gemini</span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 1, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="mt-4 text-[42px] leading-[1.06] font-semibold tracking-[-0.035em] sm:text-[54px] lg:text-[58px]"
            >
              <span className="block text-[#041335]">Your Money.</span>
              <span className="mt-1 block text-[#00B44C]">
                Smarter Decisions.
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 1, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.05 }}
              className="mt-5 text-base leading-[1.65] text-[#64748B] sm:text-[17px]"
            >
              Manage every account, track every expense, protect your savings
              and discover what you can safely spend with your personal AI
              financial guardian.
            </motion.p>

            <motion.div
              initial={{ opacity: 1, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.08 }}
              className="mt-8"
            >
              <Link
                href={ctaHref}
                className="group inline-flex h-12 items-center justify-center gap-2.5 rounded-xl bg-[#041335] px-6 text-[15px] font-medium text-white shadow-[0_8px_20px_-6px_rgba(4,19,53,0.32)] transition-all hover:bg-[#0a2158] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007A38]/40"
              >
                <span>{ctaLabel}</span>
                <ArrowRight className="h-4 w-4 text-[#00B44C] transition-transform group-hover:translate-x-0.5" />
              </Link>
            </motion.div>
          </div>

          {/* Right Column: Realistic Financial Operating System Preview */}
          <motion.div
            initial={{ opacity: 1, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="lg:col-span-7"
          >
            <div className="overflow-hidden rounded-2xl bg-white shadow-[0_28px_70px_-20px_rgba(4,19,53,0.14),0_2px_10px_rgba(4,19,53,0.04)] ring-1 ring-[#041335]/[0.08]">
              {/* Subtle OS Window Header */}
              <div className="flex items-center justify-between border-b border-slate-100 bg-[#F7F9FC]/75 px-5 py-3">
                <div className="flex items-center gap-2.5">
                  <Image
                    src="/finguard-logo.png"
                    alt=""
                    width={18}
                    height={18}
                    unoptimized
                    className="object-contain"
                  />
                  <span className="text-xs font-semibold tracking-tight text-[#041335]">
                    FinGuard Financial OS
                  </span>
                </div>
                <span className="text-[11px] font-medium text-[#64748B]">
                  Consolidated Personal Overview
                </span>
              </div>

              <div className="p-5 sm:p-6 space-y-5">
                {/* Top 3 Financial Balances */}
                <div className="grid grid-cols-3 gap-3 sm:gap-5 border-b border-slate-100 pb-5">
                  <div>
                    <p className="text-[11px] font-medium text-[#64748B]">
                      Combined balance
                    </p>
                    <p className="mt-1 font-mono-tabular text-lg sm:text-2xl font-semibold tracking-tight text-[#041335]">
                      {formatINR(breakdown.combinedBankBalancePaise)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">
                      3 accounts synced
                    </p>
                  </div>

                  <div className="border-l border-slate-100 pl-3 sm:pl-5">
                    <p className="text-[11px] font-medium text-[#007A38]">
                      Safe to spend
                    </p>
                    <p
                      data-testid="hero-safe-to-spend"
                      className="mt-1 font-mono-tabular text-lg sm:text-2xl font-semibold tracking-tight text-[#007A38]"
                    >
                      {formatINR(breakdown.safeToSpendPaise)}
                    </p>
                    <p className="mt-0.5 font-mono-tabular text-[11px] text-[#007A38]">
                      {formatINR(breakdown.dailySpendingAllowancePaise, {
                        paiseDisplay: "never",
                      })}
                      /day pace
                    </p>
                  </div>

                  <div className="border-l border-slate-100 pl-3 sm:pl-5">
                    <p className="text-[11px] font-medium text-[#64748B]">
                      Protected savings
                    </p>
                    <p className="mt-1 font-mono-tabular text-lg sm:text-2xl font-semibold tracking-tight text-[#041335]">
                      {formatINR(breakdown.protectedSavingsPaise)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">
                      Reserve intact
                    </p>
                  </div>
                </div>

                {/* Middle Split: Cashflow Trend Chart + Recent Merchant Activity */}
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-12">
                  {/* Minimalist Cashflow Trend */}
                  <div className="sm:col-span-6 flex flex-col justify-between rounded-xl bg-[#F7F9FC] p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[#041335]">
                        Income vs. Spending
                      </span>
                      <div className="flex items-center gap-3 text-[10px] text-[#64748B]">
                        <span className="inline-flex items-center gap-1">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#00B44C]" />
                          Income
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#041335]" />
                          Outflow
                        </span>
                      </div>
                    </div>

                    <svg
                      viewBox="0 0 260 105"
                      fill="none"
                      className="mt-3 h-24 w-full overflow-visible"
                      role="img"
                      aria-label="Three-month income and expense trend"
                    >
                      <defs>
                        <linearGradient
                          id="heroIncomeArea"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="0%"
                            stopColor="#00B44C"
                            stopOpacity="0.18"
                          />
                          <stop
                            offset="100%"
                            stopColor="#00B44C"
                            stopOpacity="0.0"
                          />
                        </linearGradient>
                      </defs>
                      <line
                        x1="0"
                        y1="88"
                        x2="260"
                        y2="88"
                        stroke="#E2E8F0"
                        strokeWidth="1"
                      />
                      {/* Income smooth curve */}
                      <path
                        d="M12 24 C 75 24, 110 22, 130 22 C 165 22, 205 20, 248 18 L 248 88 L 12 88 Z"
                        fill="url(#heroIncomeArea)"
                      />
                      <path
                        d="M12 24 C 75 24, 110 22, 130 22 C 165 22, 205 20, 248 18"
                        stroke="#00B44C"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                      {/* Expense curve */}
                      <path
                        d="M12 50 C 65 46, 95 54, 130 48 C 175 41, 210 62, 248 66"
                        stroke="#041335"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                      <circle cx="248" cy="18" r="3" fill="#00B44C" />
                      <circle cx="248" cy="66" r="3" fill="#041335" />
                    </svg>

                    <div className="mt-1 flex justify-between text-[10px] font-medium text-[#64748B]">
                      <span>Oct</span>
                      <span>Nov</span>
                      <span>Dec</span>
                    </div>
                  </div>

                  {/* Recent Transactions with Merchant Icons */}
                  <div className="sm:col-span-6 flex flex-col justify-between">
                    <p className="text-xs font-medium text-[#041335]">
                      Recent activity
                    </p>

                    <div className="mt-2.5 divide-y divide-slate-100">
                      <div className="flex items-center justify-between py-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#00B44C]/10 text-[#007A38]">
                            <Building2 className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-[#041335]">
                              Salary Credit
                            </p>
                            <p className="text-[10px] text-[#64748B]">
                              HDFC Primary
                            </p>
                          </div>
                        </div>
                        <span className="font-mono-tabular text-xs font-semibold text-[#007A38]">
                          +₹1,15,000
                        </span>
                      </div>

                      <div className="flex items-center justify-between py-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F7F9FC] text-[#041335]">
                            <Zap className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-[#041335]">
                              BESCOM Utilities
                            </p>
                            <p className="text-[10px] text-[#64748B]">
                              Bill Pay
                            </p>
                          </div>
                        </div>
                        <span className="font-mono-tabular text-xs font-semibold text-[#041335]">
                          −₹4,000
                        </span>
                      </div>

                      <div className="flex items-center justify-between py-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F7F9FC] text-[#041335]">
                            <Coffee className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-[#041335]">
                              Blue Tokai Coffee
                            </p>
                            <p className="text-[10px] text-[#64748B]">UPI</p>
                          </div>
                        </div>
                        <span className="font-mono-tabular text-xs font-semibold text-[#041335]">
                          −₹950
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Contextual AI Financial Insight */}
                <div className="flex items-start gap-2.5 rounded-xl bg-[#F7F9FC] px-4 py-3">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#007A38]" />
                  <p className="text-xs leading-relaxed text-[#334155]">
                    <span className="font-semibold text-[#041335]">
                      AI Guardian Insight:{" "}
                    </span>
                    ₹70,000 for upcoming monthly bills and ₹50,000 in savings
                    are set aside. Keeping daily discretionary spending within{" "}
                    <span className="font-mono-tabular font-medium text-[#041335]">
                      ₹1,538
                    </span>{" "}
                    protects your ₹10,000 monthly goal.
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
