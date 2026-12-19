import React from "react";
import { EyeOff, LockKeyhole, ShieldCheck, Sliders } from "lucide-react";

const TRUST_PRINCIPLES = [
  {
    icon: LockKeyhole,
    title: "Private by design",
    description:
      "AI insights are processed exclusively on protected backend infrastructure. Account identifiers are masked and sensitive credentials are never requested.",
  },
  {
    icon: EyeOff,
    title: "Data minimization",
    description:
      "Advisor queries receive only high-level category and balance summaries—never raw account numbers—and AI requests opt out of conversation retention.",
  },
  {
    icon: Sliders,
    title: "Always in your control",
    description:
      "FinGuard plans and reserves obligations strictly as a decision-support ledger. It never moves funds, initiates transfers, or restricts access to your money.",
  },
  {
    icon: ShieldCheck,
    title: "Transparent calculations",
    description:
      "Every spending figure and daily allowance comes with an inspectable breakdown, so you always see the exact numbers behind every recommendation.",
  },
];

export function SecurityPrivacySection() {
  return (
    <section id="security" className="scroll-mt-20 bg-[#F7F9FC] py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#007A38]">
              Security &amp; Privacy
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.025em] text-[#041335] sm:text-4xl">
              Built to earn your trust, every single day.
            </h2>
            <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#64748B]">
              Financial clarity should never come at the expense of your
              privacy. FinGuard AI is engineered around strict data boundaries
              and complete user control.
            </p>
          </div>

          <div className="lg:col-span-8 grid grid-cols-1 gap-6 sm:grid-cols-2">
            {TRUST_PRINCIPLES.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl bg-white p-6 sm:p-7 ring-1 ring-[#041335]/[0.06]"
                >
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#F7F9FC] text-[#007A38]">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 text-base font-semibold text-[#041335]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Concise About Mission Anchor (#about) */}
        <div
          id="about"
          className="scroll-mt-24 mt-20 border-t border-slate-200/80 pt-16"
        >
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-4">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#007A38]">
                About FinGuard AI
              </p>
              <h3 className="mt-2 text-2xl font-semibold tracking-tight text-[#041335]">
                Clarity before every financial commitment.
              </h3>
            </div>
            <div className="lg:col-span-8">
              <p className="text-sm sm:text-base leading-relaxed text-[#64748B]">
                FinGuard AI was created around a simple observation: modern
                households manage multiple bank accounts, credit cards, EMIs,
                and instant digital payments, yet still have to guess what is
                genuinely safe to spend. Our mission is to turn fragmented
                balances into calm, proactive financial foresight—helping people
                protect their savings, stay ahead of obligations, and make
                confident everyday money decisions.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
