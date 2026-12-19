"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  ArrowLeftRight,
  CalendarCheck2,
  CreditCard,
  Layers,
  WalletCards,
} from "lucide-react";

export function BentoFeaturesSection() {
  return (
    <section
      id="features"
      className="scroll-mt-20 bg-white py-20 sm:py-28"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#007A38]">
            Intelligent Financial Management
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.025em] text-[#041335] sm:text-4xl">
            Designed around how modern money actually moves.
          </h2>
          <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#64748B]">
            Your salary lands in one account while rent, EMIs, groceries, UPI
            payments, and savings happen across several. FinGuard connects the
            entire picture seamlessly.
          </p>
        </div>

        {/* Two Signature Asymmetric Showcases */}
        <div className="mt-14 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Feature Panel A (7 cols) */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.35 }}
            className="lg:col-span-7 flex flex-col justify-between rounded-2xl bg-[#F7F9FC] p-7 sm:p-9"
          >
            <div className="max-w-lg">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#041335] shadow-2xs">
                <Layers className="h-5 w-5 text-[#007A38]" />
              </div>
              <h3 className="mt-5 text-xl font-semibold tracking-tight text-[#041335]">
                Multi-bank clarity without double counting
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-[#64748B]">
                Designate your primary salary account while keeping emergency and
                goal savings in separate banks. Transfers between your own
                accounts are recognized automatically so they never inflate your
                monthly spending.
              </p>
            </div>

            {/* Clean Visual Illustration */}
            <div className="mt-8 rounded-xl bg-white p-5 shadow-[0_8px_24px_-12px_rgba(4,19,53,0.08)]">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-medium text-[#64748B]">
                    HDFC Salary Account
                  </p>
                  <p className="mt-0.5 font-mono-tabular text-lg font-semibold text-[#041335]">
                    ₹1,00,000
                  </p>
                </div>

                <div className="inline-flex items-center gap-1.5 self-start rounded-full bg-[#F7F9FC] px-3 py-1 text-xs font-medium text-[#007A38] sm:self-center">
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  <span>Self-transfer · Expense neutral</span>
                </div>

                <div className="sm:text-right">
                  <p className="text-xs font-medium text-[#64748B]">
                    ICICI &amp; SBI Reserves
                  </p>
                  <p className="mt-0.5 font-mono-tabular text-lg font-semibold text-[#041335]">
                    ₹50,000
                  </p>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Feature Panel B (5 cols) */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.35, delay: 0.06 }}
            className="lg:col-span-5 flex flex-col justify-between rounded-2xl bg-[#041335] p-7 sm:p-9 text-white"
          >
            <div>
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-[#00B44C]">
                <CreditCard className="h-5 w-5" />
              </div>
              <h3 className="mt-5 text-xl font-semibold tracking-tight">
                True credit card discipline
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                Unused credit card limits are never mistaken for cash. Every new
                card swipe is accounted for immediately so next month&apos;s
                statement never catches you off guard.
              </p>
            </div>

            <div className="mt-8 space-y-3 rounded-xl bg-white/[0.06] p-5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">Available Credit Limit</span>
                <span className="font-mono-tabular text-slate-400 line-through">
                  ₹3,45,000
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-white/10 pt-3 text-xs">
                <span className="text-slate-200 font-medium">
                  Current Statement Reserved
                </span>
                <span className="font-mono-tabular font-semibold text-[#00B44C]">
                  ₹5,000 Covered
                </span>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Clean 3-Column Editorial Capability Strip (No Heavy Boxes) */}
        <div className="mt-14 grid grid-cols-1 gap-10 border-t border-slate-100 pt-12 md:grid-cols-3">
          <div>
            <div className="flex items-center gap-2.5 text-sm font-semibold text-[#041335]">
              <WalletCards className="h-4 w-4 text-[#007A38]" />
              <span>Every Indian payment rail</span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
              Track UPI scans, AutoPay subscriptions, NACH EMIs, debit and
              credit cards, and ATM cash withdrawals with accurate merchant
              categorization.
            </p>
          </div>

          <div>
            <div className="flex items-center gap-2.5 text-sm font-semibold text-[#041335]">
              <CalendarCheck2 className="h-4 w-4 text-[#007A38]" />
              <span>Payday-to-payday pacing</span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
              Convert your remaining monthly spending cushion into a realistic
              daily allowance that adapts automatically as you spend or settle
              bills.
            </p>
          </div>

          <div>
            <div className="flex items-center gap-2.5 text-sm font-semibold text-[#041335]">
              <ArrowLeftRight className="h-4 w-4 text-[#007A38]" />
              <span>EMI &amp; obligation foresight</span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
              Anticipate upcoming rent, utility bills, insurance premiums, and
              loan EMIs weeks before due dates so essential commitments stay
              effortless.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
