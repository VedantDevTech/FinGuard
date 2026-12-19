"use client";

import React from "react";
import {
  AlertTriangle,
  Bot,
  Building2,
  Calculator,
  CreditCard,
  Lock,
  QrCode,
  ShieldCheck,
} from "lucide-react";

export function BentoFeaturesSection() {
  return (
    <section
      id="features"
      className="scroll-mt-20 border-b border-slate-200/75 bg-[#F6F8FA] py-20 sm:py-28"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#007A38]">
            Capabilities Architecture
          </p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-[#041335] sm:text-4xl">
            Engineered for how Indian salaries and bills actually flow.
          </h2>
          <p className="mt-3 text-sm sm:text-base text-[#64748B]">
            Salary lands in one bank while savings, UPI scans, NACH EMIs, and
            credit card cycles pull from many. Every guardrail works together.
          </p>
        </div>

        {/* Asymmetric 12-Column Bento Grid */}
        <div className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-12">
          {/* 01. Unified Banking (Wide 7 cols) */}
          <div className="md:col-span-7 flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-6 shadow-2xs">
            <div>
              <div className="flex items-center justify-between">
                <span className="font-mono-tabular text-xs font-semibold text-[#007A38]">
                  01
                </span>
                <Building2 className="h-4 w-4 text-[#64748B]" />
              </div>
              <h3 className="mt-2 text-lg font-semibold text-[#041335]">
                Unified Banking
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-[#64748B] max-w-lg">
                Track multiple savings accounts, one designated salary account,
                debit cards, and credit cards—while keeping self-transfers
                strictly cashflow-neutral.
              </p>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {[
                {
                  bank: "HDFC •••• 4821",
                  tag: "Primary Salary",
                  amt: "₹1,00,000",
                  highlight: true,
                },
                {
                  bank: "ICICI •••• 7390",
                  tag: "Reserve Savings",
                  amt: "₹30,000",
                  highlight: false,
                },
                {
                  bank: "SBI •••• 1104",
                  tag: "Goal Savings",
                  amt: "₹20,000",
                  highlight: false,
                },
              ].map((acc) => (
                <div
                  key={acc.bank}
                  className={`rounded-xl border p-3 ${
                    acc.highlight
                      ? "border-[#00B44C]/35 bg-[#00B44C]/[0.05]"
                      : "border-slate-200/80 bg-[#F6F8FA]"
                  }`}
                >
                  <p className="text-[11px] font-semibold text-[#041335]">
                    {acc.bank}
                  </p>
                  <p className="text-[10px] text-[#64748B]">{acc.tag}</p>
                  <p className="mt-2 font-mono-tabular text-sm font-bold text-[#041335]">
                    {acc.amt}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* 02. Safe-to-Spend Intelligence (5 cols) */}
          <div className="md:col-span-5 flex flex-col justify-between rounded-2xl border border-[#041335]/15 bg-[#041335] p-6 text-white shadow-2xs">
            <div>
              <div className="flex items-center justify-between">
                <span className="font-mono-tabular text-xs font-semibold text-[#00B44C]">
                  02
                </span>
                <ShieldCheck className="h-4 w-4 text-[#00B44C]" />
              </div>
              <h3 className="mt-2 text-lg font-semibold">
                Safe-to-Spend Intelligence
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-slate-300">
                Salary-aware virtual reservations deduct unpaid bills and
                protected savings before converting what remains into a daily
                allowance.
              </p>
            </div>

            <div className="mt-6 rounded-xl border border-white/10 bg-white/[0.06] p-4">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-slate-300">Daily Pacing</span>
                <span className="font-mono-tabular text-lg font-bold text-[#00B44C]">
                  ₹1,538 / day
                </span>
              </div>
              <div className="mt-2.5 flex gap-1">
                {Array.from({ length: 13 }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`h-2 flex-1 rounded-xs ${
                      idx < 9 ? "bg-[#00B44C]" : "bg-white/20"
                    }`}
                  />
                ))}
              </div>
              <p className="mt-2 text-[11px] text-slate-400">
                13 days remaining until Jan 1 salary credit
              </p>
            </div>
          </div>

          {/* 03. Smart Expense Tracking (4 cols) */}
          <div className="md:col-span-4 flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-6 shadow-2xs">
            <div>
              <div className="flex items-center justify-between">
                <span className="font-mono-tabular text-xs font-semibold text-[#007A38]">
                  03
                </span>
                <QrCode className="h-4 w-4 text-[#64748B]" />
              </div>
              <h3 className="mt-2 text-base font-semibold text-[#041335]">
                Smart Expense Tracking
              </h3>
              <p className="mt-1 text-xs text-[#64748B]">
                Tracks UPI, QR scans, cards, NEFT/IMPS, and treats ATM
                withdrawals as Cash Wallet transfers to prevent double counting.
              </p>
            </div>

            <div className="mt-5 flex flex-wrap gap-1.5">
              {[
                "UPI QR · ₹950",
                "BBPS · ₹4,000",
                "NACH · ₹15,000",
                "ATM → Cash Wallet",
                "RuPay / Visa",
              ].map((pill) => (
                <span
                  key={pill}
                  className="rounded-md border border-slate-200 bg-[#F6F8FA] px-2.5 py-1 font-mono-tabular text-[11px] font-medium text-[#041335]"
                >
                  {pill}
                </span>
              ))}
            </div>
          </div>

          {/* 04. EMI and Debt Intelligence (4 cols) */}
          <div className="md:col-span-4 flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-6 shadow-2xs">
            <div>
              <div className="flex items-center justify-between">
                <span className="font-mono-tabular text-xs font-semibold text-[#007A38]">
                  04
                </span>
                <CreditCard className="h-4 w-4 text-[#64748B]" />
              </div>
              <h3 className="mt-2 text-base font-semibold text-[#041335]">
                EMI &amp; Debt Intelligence
              </h3>
              <p className="mt-1 text-xs text-[#64748B]">
                Monitors statement dues, unbilled card spends, and loan tenure—never
                mistaking unused credit card limits for cash.
              </p>
            </div>

            <div className="mt-5 space-y-2 rounded-xl border border-slate-200/80 bg-[#F6F8FA] p-3">
              <div className="flex justify-between text-[11px]">
                <span className="font-medium text-[#041335]">
                  Unused Credit Limit
                </span>
                <span className="font-mono-tabular font-semibold text-[#64748B] line-through">
                  ₹3,45,000
                </span>
              </div>
              <p className="text-[11px] font-medium text-[#007A38]">
                ✓ Excluded from liquid Safe-to-Spend
              </p>
            </div>
          </div>

          {/* 05. Fraud and Risk Detection (4 cols) */}
          <div className="md:col-span-4 flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-6 shadow-2xs">
            <div>
              <div className="flex items-center justify-between">
                <span className="font-mono-tabular text-xs font-semibold text-[#007A38]">
                  05
                </span>
                <AlertTriangle className="h-4 w-4 text-amber-600" />
              </div>
              <h3 className="mt-2 text-base font-semibold text-[#041335]">
                Fraud &amp; Risk Detection
              </h3>
              <p className="mt-1 text-xs text-[#64748B]">
                Explainable anomaly scores flag unusual hours, high-value spikes,
                and unexpected international debits for user review.
              </p>
            </div>

            <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-amber-950">
                  02:18 AM Debit Card
                </span>
                <span className="rounded bg-amber-200/70 px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold text-amber-950">
                  Risk 64/100
                </span>
              </div>
              <p className="mt-1 text-[11px] text-amber-900/85">
                Flagged for review · User confirms or marks suspicious
              </p>
            </div>
          </div>

          {/* 06. Savings and Growth (3 cols) */}
          <div className="md:col-span-3 flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-6 shadow-2xs">
            <div>
              <div className="flex items-center justify-between">
                <span className="font-mono-tabular text-xs font-semibold text-[#007A38]">
                  06
                </span>
                <Lock className="h-4 w-4 text-[#007A38]" />
              </div>
              <h3 className="mt-2 text-base font-semibold text-[#041335]">
                Savings &amp; Growth
              </h3>
              <p className="mt-1 text-xs text-[#64748B]">
                Pay yourself first by virtually locking emergency reserves and
                monthly goals on day one.
              </p>
            </div>

            <div className="mt-5 pt-3 border-t border-slate-100">
              <p className="font-mono-tabular text-xl font-bold text-[#041335]">
                ₹60,000
              </p>
              <p className="text-[11px] text-[#007A38] font-medium">
                ₹50k locked + ₹10k Dec goal
              </p>
            </div>
          </div>

          {/* 07. Purchase Affordability (4 cols) */}
          <div className="md:col-span-4 flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-6 shadow-2xs">
            <div>
              <div className="flex items-center justify-between">
                <span className="font-mono-tabular text-xs font-semibold text-[#007A38]">
                  07
                </span>
                <Calculator className="h-4 w-4 text-[#64748B]" />
              </div>
              <h3 className="mt-2 text-base font-semibold text-[#041335]">
                Purchase Affordability
              </h3>
              <p className="mt-1 text-xs text-[#64748B]">
                Test major purchases before checkout—comparing immediate cash
                impact against future EMI obligations.
              </p>
            </div>

            <div className="mt-5 space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between rounded-lg bg-red-50 px-2.5 py-1.5 text-red-800">
                <span>₹25k Upfront Today</span>
                <span className="font-mono-tabular font-semibold">
                  −₹5,000 Shortfall
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-[#00B44C]/10 px-2.5 py-1.5 text-[#007A38]">
                <span>Wait Next Cycle</span>
                <span className="font-mono-tabular font-semibold">
                  Bills Protected
                </span>
              </div>
            </div>
          </div>

          {/* 08. AI Financial Guardian (5 cols) */}
          <div className="md:col-span-5 flex flex-col justify-between rounded-2xl border border-blue-200/90 bg-gradient-to-br from-blue-50/50 via-white to-white p-6 shadow-2xs">
            <div>
              <div className="flex items-center justify-between">
                <span className="font-mono-tabular text-xs font-semibold text-blue-700">
                  08
                </span>
                <Bot className="h-4 w-4 text-blue-600" />
              </div>
              <h3 className="mt-2 text-base font-semibold text-[#041335]">
                AI Financial Guardian
              </h3>
              <p className="mt-1 text-xs text-[#64748B]">
                Deterministic TypeScript functions compute every figure first;
                Google Gemini explains the &ldquo;why&rdquo; in plain language
                via strict JSON schemas.
              </p>
            </div>

            <div className="mt-5 rounded-xl border border-blue-200/75 bg-white p-3.5 text-xs">
              <p className="font-semibold text-[#041335]">
                &ldquo;Keep daily UPI spend under ₹1,538 to protect your ₹10,000
                December goal.&rdquo;
              </p>
              <p className="mt-1 text-[11px] text-blue-700 font-medium">
                Grounded via @google/genai · Server-only API
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
