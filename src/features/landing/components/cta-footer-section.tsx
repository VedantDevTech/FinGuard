"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { FinGuardLogo } from "@/components/brand/finguard-logo";
import { useAuth } from "@/features/auth/auth-context";

export function CtaFooterSection() {
  const { user } = useAuth();
  const ctaHref = user
    ? user.emailVerified
      ? "/dashboard"
      : "/verify-email"
    : "/signup";
  const ctaLabel = user ? "Open Dashboard" : "Get Started";

  return (
    <>
      {/* FINAL GET STARTED CTA */}
      <section className="bg-[#F7F9FC] py-20 sm:py-24">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-3xl bg-[#041335] px-6 py-16 text-center text-white shadow-[0_24px_60px_-20px_rgba(4,19,53,0.35)] sm:px-14 sm:py-20">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-28 left-1/2 -translate-x-1/2 h-72 w-[420px] rounded-full bg-[#00B44C]/18 blur-3xl"
            />

            <div className="relative mx-auto max-w-xl">
              <h2 className="text-3xl font-semibold tracking-[-0.025em] text-white sm:text-4xl">
                Ready for calmer financial decisions?
              </h2>
              <p className="mt-4 text-sm sm:text-base leading-relaxed text-slate-300">
                Bring your accounts, monthly commitments, and savings goals
                together—and always know what you can truly afford.
              </p>

              <div className="mt-8 flex justify-center">
                <Link
                  href={ctaHref}
                  className="group inline-flex h-12 items-center justify-center gap-2.5 rounded-xl bg-[#00B44C] px-7 text-[15px] font-semibold text-[#041335] transition-all hover:bg-[#1cc463] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                >
                  <span>{ctaLabel}</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PROFESSIONAL FOOTER */}
      <footer className="border-t border-slate-200/75 bg-white py-14 text-[#041335]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
            <div className="md:col-span-5 space-y-4">
              <FinGuardLogo showTagline />
              <p className="max-w-sm text-xs sm:text-[13px] leading-relaxed text-[#64748B]">
                Personal financial intelligence for everyday peace of mind.
                Consolidate balances, protect savings, anticipate bills, and
                spend with clarity.
              </p>
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B]">
                <Sparkles className="h-3.5 w-3.5 text-[#007A38]" />
                <span>Powered by Google Gemini</span>
              </div>
            </div>

            <div className="md:col-span-2 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#041335]">
                Platform
              </p>
              <ul className="space-y-2.5 text-xs sm:text-[13px] text-[#64748B]">
                <li>
                  <a
                    href="#features"
                    className="transition-colors hover:text-[#041335]"
                  >
                    Features
                  </a>
                </li>
                <li>
                  <a
                    href="#ai-advisor"
                    className="transition-colors hover:text-[#041335]"
                  >
                    AI Advisor
                  </a>
                </li>
                <li>
                  <a
                    href="#security"
                    className="transition-colors hover:text-[#041335]"
                  >
                    Security
                  </a>
                </li>
                <li>
                  <a
                    href="#about"
                    className="transition-colors hover:text-[#041335]"
                  >
                    About
                  </a>
                </li>
              </ul>
            </div>

            <div className="md:col-span-2 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#041335]">
                Account
              </p>
              <ul className="space-y-2.5 text-xs sm:text-[13px] text-[#64748B]">
                <li>
                  <Link
                    href="/login"
                    className="transition-colors hover:text-[#041335]"
                  >
                    Sign In
                  </Link>
                </li>
                <li>
                  <Link
                    href={ctaHref}
                    className="transition-colors hover:text-[#041335]"
                  >
                    {ctaLabel}
                  </Link>
                </li>
                <li>
                  <a
                    href="#faq"
                    className="transition-colors hover:text-[#041335]"
                  >
                    FAQ
                  </a>
                </li>
              </ul>
            </div>

            <div className="md:col-span-3 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#041335]">
                Privacy &amp; Control
              </p>
              <p className="text-xs leading-relaxed text-[#64748B]">
                FinGuard AI is a financial planning and decision-support
                platform. We never request banking passwords, lock real funds,
                or initiate unauthorized transactions.
              </p>
            </div>
          </div>

          <div className="mt-12 flex flex-col gap-3 border-t border-slate-100 pt-6 text-xs text-[#64748B] sm:flex-row sm:items-center sm:justify-between">
            <p>© {new Date().getFullYear()} FinGuard AI. All rights reserved.</p>
            <p>Know what you can truly afford.</p>
          </div>
        </div>
      </footer>
    </>
  );
}
