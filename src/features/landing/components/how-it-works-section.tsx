"use client";

import React from "react";
import { motion } from "framer-motion";
import { Layers, LockKeyhole, Sparkles } from "lucide-react";

const STEPS = [
  {
    number: "01",
    title: "Bring your finances together.",
    description:
      "Consolidate your primary salary account, secondary savings accounts, Cash Wallet, credit card dues, and loan EMIs into a single unified ledger—without double-counting self-transfers.",
    icon: Layers,
    metric: "3 Banks + Cards + Cash",
  },
  {
    number: "02",
    title: "Reserve bills and protect savings.",
    description:
      "Virtually ring-fence existing emergency savings, upcoming rent, utilities, EMIs, and your monthly wealth target on payday so essential money is never mistaken for spending cash.",
    icon: LockKeyhole,
    metric: "Virtual Guardrails Only",
  },
  {
    number: "03",
    title: "Make informed spending decisions.",
    description:
      "Track your real-time Safe-to-Spend balance and daily allowance, review unusual payments, and ask Google Gemini grounded affordability questions before committing.",
    icon: Sparkles,
    metric: "Grounded Daily Clarity",
  },
];

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      className="scroll-mt-20 border-b border-slate-200/75 bg-white py-20 sm:py-28"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#007A38]">
            Three-Step Workflow
          </p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-[#041335] sm:text-4xl">
            From fragmented balances to calm financial clarity.
          </h2>
        </div>

        <div className="relative mt-14">
          {/* Desktop Connecting Line */}
          <div
            aria-hidden="true"
            className="hidden lg:block absolute top-8 left-[12%] right-[12%] h-px bg-gradient-to-r from-[#041335]/15 via-[#00B44C]/50 to-[#041335]/15"
          />

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
            {STEPS.map((step, idx) => {
              const Icon = step.icon;
              return (
                <motion.div
                  key={step.number}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-60px" }}
                  transition={{ duration: 0.35, delay: idx * 0.08 }}
                  className="relative flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-[#F6F8FA]/65 p-6 sm:p-7"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="relative z-10 flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#041335] shadow-2xs">
                        <Icon className="h-5 w-5 text-[#007A38]" />
                      </div>
                      <span className="font-mono-tabular text-sm font-bold text-[#007A38]">
                        {step.number}
                      </span>
                    </div>

                    <h3 className="mt-6 text-lg font-semibold text-[#041335]">
                      {step.title}
                    </h3>
                    <p className="mt-2.5 text-xs sm:text-sm leading-relaxed text-[#64748B]">
                      {step.description}
                    </p>
                  </div>

                  <div className="mt-6 border-t border-slate-200/75 pt-3.5">
                    <span className="font-mono-tabular text-xs font-medium text-[#041335]">
                      {step.metric}
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
