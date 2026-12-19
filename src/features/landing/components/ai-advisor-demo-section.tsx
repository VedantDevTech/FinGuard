"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Send, Sparkles } from "lucide-react";
import type {
  InsightApiResponse,
  InsightRequestPayload,
} from "@/features/ai-insights/schemas/insight-schema";
import { formatINR } from "@/features/finance/currency";
import { createInitialDemoLedgerState } from "@/features/finance/data/synthetic-indian-data";
import {
  calculateCategoryBreakdown,
  calculateSafeToSpend,
} from "@/features/finance/engine/safe-to-spend";
import { cn } from "@/lib/utils";

const ADVISOR_PROMPTS = [
  "Can I afford a ₹75,000 iPhone?",
  "Where did my salary go?",
  "Can I afford a vacation next month?",
  "What happens if I take another EMI?",
];

export function AiAdvisorDemoSection() {
  const ledger = useMemo(() => createInitialDemoLedgerState(), []);
  const breakdown = useMemo(() => calculateSafeToSpend(ledger), [ledger]);
  const categories = useMemo(
    () => calculateCategoryBreakdown(ledger),
    [ledger]
  );

  const [activePrompt, setActivePrompt] = useState(ADVISOR_PROMPTS[0]!);
  const [customInput, setCustomInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<InsightApiResponse | null>(null);

  const snapshot: InsightRequestPayload["deterministicSnapshot"] = useMemo(
    () => ({
      activeCycleMonth: ledger.config.activeCycleMonth,
      combinedBankBalanceFormatted: formatINR(
        breakdown.combinedBankBalancePaise
      ),
      protectedSavingsFormatted: formatINR(breakdown.protectedSavingsPaise),
      remainingUnpaidObligationsFormatted: formatINR(
        breakdown.remainingUnpaidObligationsPaise
      ),
      remainingSavingsGoalFormatted: formatINR(
        breakdown.remainingSavingsReservationPaise
      ),
      uncoveredCreditCommitmentsFormatted: formatINR(
        breakdown.uncoveredCreditCommitmentsPaise
      ),
      safeToSpendFormatted: formatINR(breakdown.safeToSpendPaise),
      isShortfall: breakdown.isShortfall,
      shortfallFormatted: formatINR(breakdown.shortfallAmountPaise),
      daysUntilNextSalary: breakdown.daysUntilNextSalary,
      dailyAllowanceFormatted: formatINR(
        breakdown.dailySpendingAllowancePaise,
        { paiseDisplay: "never" }
      ),
      monthlySalaryFormatted: formatINR(ledger.config.monthlyNetSalaryPaise),
      topSpendingCategories: categories.slice(0, 5).map((c) => ({
        label: c.label,
        amountFormatted: formatINR(c.amountPaise),
        sharePercent: c.sharePercent,
        classification: c.classification,
      })),
      upcomingDueSoonTitles: ledger.obligations
        .slice(0, 5)
        .map((o) => `${o.title} (${formatINR(o.allocatedPaise)})`),
      flaggedTransactionCount: 1,
    }),
    [breakdown, categories, ledger]
  );

  const askQuestion = useCallback(
    async (question: string) => {
      setActivePrompt(question);
      setLoading(true);
      try {
        const res = await fetch("/api/insights", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userQuestion: question,
            deterministicSnapshot: snapshot,
          } satisfies InsightRequestPayload),
        });
        const data = (await res.json()) as InsightApiResponse;
        setResponse(data);
      } catch {
        setResponse({
          mode: "api_error",
          generatedAtIso: new Date().toISOString(),
          insight: {
            headline: "Staying within your ₹20,000 monthly spending cushion",
            explanation:
              "With ₹70,000 set aside for monthly bills and ₹50,000 protected in emergency reserves, keeping new commitments under ₹20,000 preserves your savings plan.",
            actionableTip:
              "Pace discretionary purchases at ₹1,538 per day until your next salary arrives.",
            focusArea: "safe_to_spend_pacing",
          },
        });
      } finally {
        setLoading(false);
      }
    },
    [snapshot]
  );

  useEffect(() => {
    void askQuestion(ADVISOR_PROMPTS[0]!);
  }, [askQuestion]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customInput.trim();
    if (!trimmed) return;
    setCustomInput("");
    void askQuestion(trimmed);
  };

  return (
    <section id="ai-advisor" className="scroll-mt-20 bg-white py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-center">
          {/* Left Editorial Column */}
          <div className="lg:col-span-5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#007A38]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>AI Financial Advisor</span>
            </div>

            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.025em] text-[#041335] sm:text-4xl">
              Ask before you spend.
            </h2>

            <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#64748B]">
              Get clear, calm answers grounded in your actual balances, upcoming
              bills, and savings goals—powered by Google Gemini. Know the exact
              trade-off of a big purchase or new EMI before you commit.
            </p>

            <div className="mt-7 space-y-2">
              {ADVISOR_PROMPTS.map((q) => {
                const selected = activePrompt === q;
                return (
                  <button
                    key={q}
                    type="button"
                    disabled={loading}
                    onClick={() => void askQuestion(q)}
                    className={cn(
                      "flex w-full items-center justify-between rounded-xl px-4 py-3 text-left text-sm font-medium transition-all cursor-pointer",
                      selected
                        ? "bg-[#041335] text-white shadow-xs"
                        : "bg-[#F7F9FC] text-[#334155] hover:bg-slate-200/60 hover:text-[#041335]"
                    )}
                  >
                    <span>{q}</span>
                    <span
                      className={cn(
                        "text-xs",
                        selected ? "text-[#00B44C]" : "text-[#64748B]"
                      )}
                    >
                      →
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Conversational Panel */}
          <div className="lg:col-span-7 rounded-2xl bg-[#F7F9FC] p-5 sm:p-8 ring-1 ring-[#041335]/[0.06]">
            <div className="flex items-center justify-between border-b border-slate-200/70 pb-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#041335] text-[#00B44C]">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#041335]">
                    FinGuard Advisor
                  </p>
                  <p className="text-xs text-[#64748B]">
                    Powered by Google Gemini
                  </p>
                </div>
              </div>

              <span className="rounded-full bg-white px-3 py-1 text-[11px] font-medium text-[#64748B] ring-1 ring-slate-200/80">
                {response?.mode === "gemini_live"
                  ? "Live Response"
                  : "Sample Scenario"}
              </span>
            </div>

            <div className="mt-5 space-y-4">
              {/* User Question */}
              <div className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#041335] px-4 py-3 text-sm font-medium text-white">
                  {activePrompt}
                </div>
              </div>

              {/* Advisor Answer */}
              <div className="rounded-2xl rounded-tl-sm bg-white p-5 sm:p-6 shadow-[0_12px_32px_-16px_rgba(4,19,53,0.10)]">
                {loading ? (
                  <div className="space-y-2.5 animate-pulse">
                    <div className="h-4 w-3/4 rounded bg-slate-200" />
                    <div className="h-3 w-full rounded bg-slate-100" />
                    <div className="h-3 w-5/6 rounded bg-slate-100" />
                  </div>
                ) : response ? (
                  <div className="space-y-3">
                    <p className="text-[15px] font-semibold text-[#041335]">
                      {response.insight.headline}
                    </p>
                    <p className="text-sm leading-relaxed text-[#334155]">
                      {response.insight.explanation}
                    </p>
                    <div className="rounded-xl bg-[#F7F9FC] px-4 py-3 text-xs sm:text-[13px] leading-relaxed text-[#041335]">
                      <span className="font-semibold text-[#007A38]">
                        Recommendation:{" "}
                      </span>
                      {response.insight.actionableTip}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>

            {/* Custom Question Input */}
            <form onSubmit={handleSubmit} className="mt-5 flex gap-2.5">
              <input
                type="text"
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                placeholder="Ask a financial question..."
                aria-label="Ask a financial question"
                className="h-11 flex-1 rounded-xl bg-white px-4 text-sm text-[#041335] ring-1 ring-slate-200/90 placeholder:text-[#64748B] focus:ring-2 focus:ring-[#007A38]/40 focus:outline-none"
              />
              <button
                type="submit"
                disabled={loading || !customInput.trim()}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#041335] px-5 text-sm font-medium text-white transition-colors hover:bg-[#0a2158] disabled:opacity-50 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5 text-[#00B44C]" />
                <span>Ask</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
