"use client";

import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

const FAQ_ITEMS = [
  {
    q: "What is FinGuard AI?",
    a: "FinGuard AI is a proactive personal financial guardian built for Indian salaried users. It consolidates multi-bank balances, virtually ring-fences upcoming essential obligations and protected savings, flags unusual transactions for review, and pairs deterministic integer-paise accounting with grounded Google Gemini explanations.",
  },
  {
    q: "How is my safe-to-spend amount calculated?",
    a: "Safe-to-Spend equals your current eligible liquid bank (and tracked cash) balances minus protected existing savings, minus remaining unpaid monthly obligations, minus your active monthly savings goal reservation, minus any uncovered unbilled credit card purchases. Unused credit card limits are never counted as cash.",
  },
  {
    q: "Can I manage multiple accounts?",
    a: "Yes. You can track one primary salary account alongside multiple secondary savings accounts, a physical Cash Wallet, debit cards, credit cards, and loan EMIs. Internal transfers between your owned bank accounts are recognized automatically so they never inflate income or expenses.",
  },
  {
    q: "Does FinGuard physically lock my money?",
    a: "No. FinGuard AI never blocks bank accounts, holds funds, or transfers real money. All reservations for rent, bills, EMIs, and savings are transparent virtual accounting guardrails designed to give you accurate spending clarity.",
  },
  {
    q: "How does Gemini help me?",
    a: "Deterministic TypeScript functions compute every rupee figure first—preventing AI arithmetic errors or hallucinated balances. Our server-side Google Gemini integration (@google/genai) then translates those verified numbers into clear, personalized answers when you ask where your salary went or whether a purchase fits your budget.",
  },
  {
    q: "Can FinGuard detect suspicious transactions?",
    a: "FinGuard evaluates explainable risk signals such as unusual late-night hours, unfamiliar merchants, high-value spending spikes, and unexpected international card charges. Flagged entries are surfaced as review indicators so you can confirm legitimate purchases or mark them suspicious.",
  },
  {
    q: "Is this connected to real bank accounts?",
    a: "No. This hackathon application uses realistic, internally consistent synthetic Indian financial data (Oct–Dec 2026) and manual demo entry. Real bank credentials are never requested, and simulated accounts are clearly badged throughout the interface.",
  },
  {
    q: "How is my financial information handled?",
    a: "Interactive changes you make in the demo are stored locally in your browser's localStorage and can be reset to baseline in one click. When generating AI insights, only aggregated rupee summaries (without raw account numbers) are sent to our server-only Gemini endpoint with server retention disabled (store: false).",
  },
];

export function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section
      id="faq"
      className="scroll-mt-20 border-b border-slate-200/75 bg-white py-20 sm:py-28"
    >
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#007A38]">
            Frequently Asked Questions
          </p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-[#041335] sm:text-4xl">
            Clear answers on how FinGuard AI works.
          </h2>
        </div>

        <div className="mt-12 divide-y divide-slate-200/90 rounded-2xl border border-slate-200/90 bg-white">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIndex === idx;
            const panelId = `faq-panel-${idx}`;
            const buttonId = `faq-btn-${idx}`;

            return (
              <div key={item.q} className="px-5 sm:px-6">
                <h3>
                  <button
                    id={buttonId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenIndex(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 py-4.5 text-left text-sm sm:text-[15px] font-semibold text-[#041335] transition-colors hover:text-[#007A38] focus-visible:outline-none cursor-pointer"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 shrink-0 text-[#64748B] transition-transform duration-200",
                        isOpen && "rotate-180 text-[#007A38]"
                      )}
                    />
                  </button>
                </h3>

                {isOpen && (
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={buttonId}
                    className="pb-5 pr-6 text-xs sm:text-sm leading-relaxed text-[#64748B]"
                  >
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
