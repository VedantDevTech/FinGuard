"use client";

import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

const FAQ_ITEMS = [
  {
    q: "What is FinGuard AI?",
    a: "FinGuard AI is a personal financial planning platform built for Indian households and salaried professionals. It brings your accounts, bills, EMIs, and savings goals into one view so you always know what you can truly afford to spend.",
  },
  {
    q: "How is my safe-to-spend amount calculated?",
    a: "Your Safe-to-Spend balance starts with your eligible liquid cash balances and subtracts your protected savings reserve, unpaid monthly bills and EMIs, your monthly savings goal, and any unbilled credit card purchases. Unused credit card limits are never counted as available money.",
  },
  {
    q: "Can I manage multiple accounts and cards?",
    a: "Yes. You can designate one primary salary account alongside multiple savings accounts, cash on hand, debit cards, credit cards, and loans. Transfers between your own accounts are recognized automatically so they are never counted twice.",
  },
  {
    q: "Does FinGuard physically lock or move my money?",
    a: "Never. FinGuard AI sets aside your bills and savings purely within your planning view so you see an accurate spending balance—your actual bank accounts remain completely untouched and under your sole control.",
  },
  {
    q: "How does the AI financial advisor work?",
    a: "Every balance, obligation, and budget figure is calculated accurately first, and Google Gemini translates those verified numbers into clear answers when you ask about spending habits, upcoming bills, or major purchases.",
  },
  {
    q: "How does unusual payment protection help me?",
    a: "FinGuard highlights transactions that depart from your normal patterns—such as late-night charges, unfamiliar merchants, or unusually large amounts—and explains why each item stood out so you can confirm or flag it.",
  },
  {
    q: "Does FinGuard connect directly to live bank accounts today?",
    a: "FinGuard currently supports structured manual tracking without requesting bank passwords, PINs, or live banking credentials, keeping you in complete control of the financial data in your workspace.",
  },
];

export function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="faq" className="scroll-mt-20 bg-white py-20 sm:py-28">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#007A38]">
            FAQ
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.025em] text-[#041335] sm:text-4xl">
            Common questions, answered clearly.
          </h2>
        </div>

        <div className="mt-12 divide-y divide-slate-200/80 border-t border-b border-slate-200/80">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIndex === idx;
            const panelId = `faq-panel-${idx}`;
            const buttonId = `faq-btn-${idx}`;

            return (
              <div key={item.q}>
                <h3>
                  <button
                    id={buttonId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenIndex(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 py-5 text-left text-[15px] font-medium text-[#041335] transition-colors hover:text-[#007A38] focus-visible:outline-none cursor-pointer"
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
                    className="pb-5 pr-8 text-sm leading-relaxed text-[#64748B]"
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
