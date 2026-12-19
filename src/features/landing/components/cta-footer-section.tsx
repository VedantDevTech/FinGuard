import React from "react";
import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { FinGuardLogo } from "@/components/brand/finguard-logo";

export function CtaFooterSection() {
  return (
    <>
      {/* SECTION 11 — FINAL CTA */}
      <section className="border-b border-slate-200/80 bg-[#F6F8FA] py-20 sm:py-24">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-3xl bg-[#041335] px-6 py-14 text-center text-white shadow-lg sm:px-14 sm:py-16">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 left-1/2 -translate-x-1/2 h-64 w-96 rounded-full bg-[#00B44C]/20 blur-3xl"
            />

            <div className="relative mx-auto max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#34D399]">
                Interactive Financial Sandbox
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                Take control of your next financial decision.
              </h2>
              <p className="mt-4 text-sm sm:text-base text-slate-300">
                Inspect your live Safe-to-Spend waterfall, record UPI and card
                transactions, settle reserved bills, and test grounded Gemini
                financial guidance right in your browser.
              </p>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/dashboard"
                  className="group inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#00B44C] px-6 text-sm font-semibold text-[#041335] shadow-sm transition-all hover:bg-[#34D399] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
                >
                  <span>Explore FinGuard AI</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Link>

                <a
                  href="#simulator"
                  className="inline-flex h-11 items-center justify-center rounded-lg border border-white/20 bg-white/[0.06] px-5 text-sm font-medium text-white transition-colors hover:bg-white/12"
                >
                  Try Quick Simulator
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 12 — FOOTER */}
      <footer className="bg-white py-14 text-[#041335]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
            <div className="md:col-span-5 space-y-3.5">
              <FinGuardLogo showTagline />
              <p className="max-w-sm text-xs leading-relaxed text-[#64748B]">
                Proactive financial guardian for Indian users. Consolidates
                multi-bank balances, virtually ring-fences bills and savings in
                integer paise, and delivers explainable financial clarity.
              </p>
              <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-[#F6F8FA] px-3 py-1.5 text-[11px] font-medium text-[#041335]">
                <Sparkles className="h-3.5 w-3.5 text-[#007A38]" />
                <span>Built with Google Gemini &amp; Google Cloud Run</span>
              </div>
            </div>

            <div className="md:col-span-2 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#041335]">
                Product
              </p>
              <ul className="space-y-2 text-xs text-[#64748B]">
                <li>
                  <Link
                    href="/dashboard"
                    className="hover:text-[#041335] transition-colors"
                  >
                    Live Demo Dashboard
                  </Link>
                </li>
                <li>
                  <a
                    href="#simulator"
                    className="hover:text-[#041335] transition-colors"
                  >
                    Safe-to-Spend Simulator
                  </a>
                </li>
                <li>
                  <a
                    href="#features"
                    className="hover:text-[#041335] transition-colors"
                  >
                    Capabilities
                  </a>
                </li>
                <li>
                  <a
                    href="#ai-advisor"
                    className="hover:text-[#041335] transition-colors"
                  >
                    Gemini AI Advisor
                  </a>
                </li>
              </ul>
            </div>

            <div className="md:col-span-2 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#041335]">
                Resources
              </p>
              <ul className="space-y-2 text-xs text-[#64748B]">
                <li>
                  <a
                    href="#how-it-works"
                    className="hover:text-[#041335] transition-colors"
                  >
                    How It Works
                  </a>
                </li>
                <li>
                  <a
                    href="#security"
                    className="hover:text-[#041335] transition-colors"
                  >
                    Security &amp; Architecture
                  </a>
                </li>
                <li>
                  <a
                    href="#faq"
                    className="hover:text-[#041335] transition-colors"
                  >
                    FAQ
                  </a>
                </li>
              </ul>
            </div>

            <div className="md:col-span-3 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#041335]">
                Privacy &amp; Prototype Disclosure
              </p>
              <p className="text-xs leading-relaxed text-[#64748B]">
                All accounts, cards, and transactions in this demo use synthetic
                Indian financial data stored locally in your browser. Virtual
                reservations never lock or transfer real bank money, and Gemini
                calls execute server-side with retention disabled.
              </p>
            </div>
          </div>

          <div className="mt-12 flex flex-col gap-3 border-t border-slate-200/80 pt-6 text-xs text-[#64748B] sm:flex-row sm:items-center sm:justify-between">
            <p>© 2026 FinGuard AI · Google Gemini 4 Sprints (Finance Track)</p>
            <p>Know what you can truly afford.</p>
          </div>
        </div>
      </footer>
    </>
  );
}
