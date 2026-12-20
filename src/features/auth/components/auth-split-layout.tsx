"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { FinGuardLogo } from "@/components/brand/finguard-logo";

interface AuthSplitLayoutProps {
  heading: string;
  subheading: string;
  children: React.ReactNode;
}

export function AuthSplitLayout({
  heading,
  subheading,
  children,
}: AuthSplitLayoutProps) {
  return (
    <div className="grid min-h-screen grid-cols-1 bg-white lg:grid-cols-12">
      {/* Left Column: Clean Authentication Form */}
      <div className="flex flex-col justify-between px-6 py-7 sm:px-12 lg:col-span-6 xl:px-16">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-medium text-[#64748B] transition-colors hover:text-[#041335]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to home</span>
          </Link>
        </div>

        <main className="mx-auto my-8 w-full max-w-[400px]">
          <FinGuardLogo size="lg" />

          <h1 className="mt-6 text-[28px] leading-tight font-semibold tracking-[-0.025em] text-[#041335] sm:text-3xl">
            {heading}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[#64748B]">
            {subheading}
          </p>

          <div className="mt-6">{children}</div>
        </main>

        <footer className="text-xs text-[#64748B]">
          © {new Date().getFullYear()} FinGuard AI · Know what you can truly
          afford.
        </footer>
      </div>

      {/* Right Column: Refined Miniature Financial Dashboard Preview */}
      <div className="relative hidden overflow-hidden bg-[#041335] text-white lg:col-span-6 lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -right-20 h-[440px] w-[440px] rounded-full bg-[#00B44C]/18 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 -left-16 h-80 w-80 rounded-full bg-[#00B44C]/10 blur-3xl"
        />

        <div className="relative flex items-center justify-between">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#34D399]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Personal Financial Intelligence · Powered by Gemini</span>
          </div>
          <span className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
            Illustrative Preview
          </span>
        </div>

        {/* Miniature Financial Operating System Card */}
        <motion.div
          initial={{ opacity: 0.92, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          className="relative my-auto py-6"
        >
          <div
            data-testid="auth-mini-dashboard"
            className="overflow-hidden rounded-2xl border border-white/12 bg-white/[0.06] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.45)] backdrop-blur-md"
          >
            {/* OS Top Bar */}
            <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.03] px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white p-1.5 shadow-xs">
                  <Image
                    src="/finguard-logo.png"
                    alt=""
                    width={24}
                    height={24}
                    unoptimized
                    className="object-contain"
                  />
                </div>
                <div>
                  <p className="text-sm font-semibold tracking-tight text-white">
                    FinGuard Overview
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Multi-bank salary &amp; commitment guardrail
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#00B44C]/20 px-2.5 py-1 text-[11px] font-semibold text-[#34D399]">
                <CheckCircle2 className="h-3 w-3" />
                On Track
              </span>
            </div>

            <div className="space-y-5 p-6">
              {/* Primary 2-Column Hero Metrics */}
              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
                  <p className="text-[11px] font-medium text-slate-300">
                    Combined balance
                  </p>
                  <p
                    data-testid="preview-combined-balance"
                    className="mt-1 font-mono text-2xl font-semibold tracking-tight text-white"
                  >
                    ₹1,50,000
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    3 savings &amp; salary accounts
                  </p>
                </div>

                <div className="rounded-xl border border-[#00B44C]/35 bg-[#00B44C]/15 p-4">
                  <p className="text-[11px] font-medium text-[#34D399]">
                    Safe to spend
                  </p>
                  <p
                    data-testid="preview-safe-to-spend"
                    className="mt-1 font-mono text-2xl font-semibold tracking-tight text-white"
                  >
                    ₹20,000
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-emerald-200/90">
                    ₹1,667/day until payday
                  </p>
                </div>
              </div>

              {/* Secondary Breakdown Metrics */}
              <div className="grid grid-cols-2 gap-4">
                <div className="flex items-center justify-between rounded-xl bg-white/[0.04] px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="h-4 w-4 text-[#34D399]" />
                    <div>
                      <p className="text-[11px] text-slate-300">
                        Protected savings
                      </p>
                      <p
                        data-testid="preview-protected-savings"
                        className="font-mono text-sm font-semibold text-white"
                      >
                        ₹60,000
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400">
                    40%
                  </span>
                </div>

                <div className="flex items-center justify-between rounded-xl bg-white/[0.04] px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <CalendarClock className="h-4 w-4 text-slate-300" />
                    <div>
                      <p className="text-[11px] text-slate-300">
                        Monthly obligations
                      </p>
                      <p
                        data-testid="preview-monthly-obligations"
                        className="font-mono text-sm font-semibold text-white"
                      >
                        ₹70,000
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400">
                    47%
                  </span>
                </div>
              </div>

              {/* Proportional Virtual Allocation Bar (60k / 70k / 20k = 150k) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] text-slate-300">
                  <span>Protected (₹60k)</span>
                  <span>Obligations (₹70k)</span>
                  <span className="font-medium text-[#34D399]">
                    Safe (₹20k)
                  </span>
                </div>
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/10 p-0.5 gap-0.5">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: "40%" }}
                    transition={{ duration: 0.45, ease: "easeOut" }}
                    className="rounded-l-full bg-white/80"
                  />
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: "46.7%" }}
                    transition={{ duration: 0.5, delay: 0.05, ease: "easeOut" }}
                    className="bg-slate-400/75"
                  />
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: "13.3%" }}
                    transition={{ duration: 0.55, delay: 0.1, ease: "easeOut" }}
                    className="rounded-r-full bg-[#00B44C]"
                  />
                </div>
              </div>

              {/* Miniature Cashflow Trend Visualization */}
              <div className="rounded-xl border border-white/8 bg-white/[0.03] px-4 py-3">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-200">
                    <TrendingUp className="h-3.5 w-3.5 text-[#34D399]" />
                    Monthly Balance Discipline
                  </span>
                  <span className="text-slate-400">Sep – Dec</span>
                </div>
                <svg
                  viewBox="0 0 280 54"
                  fill="none"
                  className="mt-2 h-12 w-full"
                  role="img"
                  aria-label="Illustrative monthly cashflow curve"
                >
                  <defs>
                    <linearGradient
                      id="authEmeraldFill"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor="#00B44C"
                        stopOpacity="0.28"
                      />
                      <stop
                        offset="100%"
                        stopColor="#00B44C"
                        stopOpacity="0"
                      />
                    </linearGradient>
                  </defs>
                  <path
                    d="M8 38 C 65 36, 95 28, 145 24 C 195 20, 230 15, 272 11 L 272 50 L 8 50 Z"
                    fill="url(#authEmeraldFill)"
                  />
                  <path
                    d="M8 38 C 65 36, 95 28, 145 24 C 195 20, 230 15, 272 11"
                    stroke="#00B44C"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <circle cx="272" cy="11" r="3" fill="#34D399" />
                </svg>
              </div>
            </div>
          </div>
        </motion.div>

        <p className="relative text-xs leading-relaxed text-slate-400">
          Virtual reservations help you plan ahead—your money always stays in
          your own bank accounts, and we never ask for banking passwords or
          PINs.
        </p>
      </div>
    </div>
  );
}

export function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v2.98h3.86c2.26-2.09 3.56-5.17 3.56-8.8z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-2.98c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.31c-.24-.72-.38-1.49-.38-2.31s.14-1.59.38-2.31V6.6H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.4l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.6l3.98 3.09c.95-2.85 3.6-4.94 6.73-4.94z"
      />
    </svg>
  );
}
