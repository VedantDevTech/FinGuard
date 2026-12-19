import React from "react";
import {
  Calculator,
  Database,
  EyeOff,
  Server,
  Sliders,
  UserCheck,
} from "lucide-react";

const SECURITY_PILLARS = [
  {
    icon: Server,
    title: "Server-side API integration",
    description:
      "All Google Gemini API calls run exclusively in a server-only Node.js route handler using @google/genai. API keys are never bundled or exposed to the browser.",
  },
  {
    icon: EyeOff,
    title: "Masked account information",
    description:
      "Accounts and cards are modeled with masked last-four identifiers (such as •••• 4821). Only sanitized rupee aggregates—never account numbers—are passed to AI prompts.",
  },
  {
    icon: Calculator,
    title: "Explainable financial calculations",
    description:
      "Every balance, bill deduction, and daily allowance is computed deterministically in integer paise TypeScript functions with an inspectable formula waterfall.",
  },
  {
    icon: UserCheck,
    title: "User-controlled financial decisions",
    description:
      "FinGuard AI virtually reserves obligations as accounting guardrails—it never moves real bank funds, executes investments, or blocks accounts.",
  },
  {
    icon: Database,
    title: "Synthetic demo data",
    description:
      "This prototype operates on realistic synthetic Indian financial data persisted locally in your browser—no real banking credentials or OTPs are requested.",
  },
  {
    icon: Sliders,
    title: "Privacy-conscious architecture",
    description:
      "Gemini Interactions API requests explicitly opt out of server conversation retention (store: false) and validate outputs via strict Zod schemas.",
  },
];

export function SecurityPrivacySection() {
  return (
    <section
      id="security"
      className="scroll-mt-20 border-b border-slate-200/75 bg-[#F6F8FA] py-20 sm:py-28"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#007A38]">
            Transparent Engineering
          </p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-[#041335] sm:text-4xl">
            Built with privacy, honesty, and explainability first.
          </h2>
          <p className="mt-3 text-sm sm:text-base text-[#64748B]">
            Financial software earns trust through verifiable architecture—not
            inflated claims. Here is exactly how FinGuard AI handles data and
            calculations today.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SECURITY_PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-2xs"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F6F8FA] text-[#041335] ring-1 ring-inset ring-slate-200">
                  <Icon className="h-4 w-4 text-[#007A38]" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-[#041335]">
                  {item.title}
                </h3>
                <p className="mt-2 text-xs sm:text-[13px] leading-relaxed text-[#64748B]">
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
