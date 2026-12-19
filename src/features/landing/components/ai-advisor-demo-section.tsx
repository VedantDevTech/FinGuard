"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Bot, CheckCircle2, KeyRound, Send, Sparkles } from "lucide-react";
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

const EXAMPLE_QUESTIONS = [
  "Can I afford a ₹75,000 iPhone?",
  "Where did my salary go?",
  "Can I afford a vacation next month?",
  "What happens if I take another EMI?",
];

export function AiAdvisorDemoSection() {
  const demoLedger = useMemo(() => createInitialDemoLedgerState(), []);
  const breakdown = useMemo(
    () => calculateSafeToSpend(demoLedger),
    [demoLedger]
  );
  const categories = useMemo(
    () => calculateCategoryBreakdown(demoLedger),
    [demoLedger]
  );

  const [activeQuestion, setActiveQuestion] = useState(EXAMPLE_QUESTIONS[0]!);
  const [customInput, setCustomInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [apiResponse, setApiResponse] = useState<InsightApiResponse | null>(
    null
  );

  const deterministicSnapshot: InsightRequestPayload["deterministicSnapshot"] =
    useMemo(
      () => ({
        activeCycleMonth: demoLedger.config.activeCycleMonth,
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
        monthlySalaryFormatted: formatINR(
          demoLedger.config.monthlyNetSalaryPaise
        ),
        topSpendingCategories: categories.slice(0, 5).map((c) => ({
          label: c.label,
          amountFormatted: formatINR(c.amountPaise),
          sharePercent: c.sharePercent,
          classification: c.classification,
        })),
        upcomingDueSoonTitles: demoLedger.obligations
          .slice(0, 5)
          .map((o) => `${o.title} (${formatINR(o.allocatedPaise)})`),
        flaggedTransactionCount: 1,
      }),
      [breakdown, categories, demoLedger]
    );

  const askAdvisor = useCallback(
    async (questionText: string) => {
      setActiveQuestion(questionText);
      setLoading(true);
      try {
        const res = await fetch("/api/insights", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userQuestion: questionText,
            deterministicSnapshot,
          } satisfies InsightRequestPayload),
        });
        const data = (await res.json()) as InsightApiResponse;
        setApiResponse(data);
      } catch {
        setApiResponse({
          mode: "api_error",
          generatedAtIso: new Date().toISOString(),
          insight: {
            headline: `Evaluating "${questionText}" against ₹20,000 Safe-to-Spend`,
            explanation:
              "Out of ₹1,50,000 combined bank balance, ₹50,000 is protected savings, ₹70,000 is reserved for bills, and ₹10,000 is held for this month's goal.",
            actionableTip:
              "Keep discretionary commitments within ₹20,000 this cycle to avoid dipping into bill reserves.",
            focusArea: "safe_to_spend_pacing",
          },
        });
      } finally {
        setLoading(false);
      }
    },
    [deterministicSnapshot]
  );

  useEffect(() => {
    void askAdvisor(EXAMPLE_QUESTIONS[0]!);
  }, [askAdvisor]);

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customInput.trim();
    if (!trimmed) return;
    setCustomInput("");
    void askAdvisor(trimmed);
  };

  return (
    <section
      id="ai-advisor"
      className="scroll-mt-20 border-b border-slate-200/75 bg-white py-20 sm:py-28"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
          {/* Left Column: Explanation & Preset Question Prompts */}
          <div className="lg:col-span-5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 ring-1 ring-inset ring-blue-600/20">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Gemini Financial Guardian</span>
            </div>

            <h2 className="mt-4 text-3xl font-semibold tracking-tight text-[#041335] sm:text-4xl">
              Ask before you spend.
            </h2>

            <p className="mt-3 text-sm sm:text-base leading-relaxed text-[#64748B]">
              Generic chatbots guess math. FinGuard AI computes balances,
              obligations, and EMI ratios deterministically in TypeScript first,
              then passes verified figures to Google Gemini on the server for
              clear, grounded guidance.
            </p>

            <div className="mt-6 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Select an Example Question
              </p>
              {EXAMPLE_QUESTIONS.map((q) => {
                const isSelected = activeQuestion === q;
                return (
                  <button
                    key={q}
                    type="button"
                    disabled={loading}
                    onClick={() => void askAdvisor(q)}
                    className={cn(
                      "flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-xs sm:text-sm font-medium transition-all cursor-pointer",
                      isSelected
                        ? "border-[#041335] bg-[#041335] text-white shadow-xs"
                        : "border-slate-200 bg-[#F6F8FA] text-[#041335] hover:border-slate-300 hover:bg-white"
                    )}
                  >
                    <span>{q}</span>
                    <span
                      className={cn(
                        "text-xs",
                        isSelected ? "text-[#00B44C]" : "text-[#64748B]"
                      )}
                    >
                      →
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column: Live Conversational Workspace */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200/95 bg-[#F6F8FA] p-4 sm:p-6 shadow-[0_14px_34px_-14px_rgba(4,19,53,0.10)]">
            {/* Header Status Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-3.5">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#041335] text-[#00B44C]">
                  <Bot className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#041335]">
                    FinGuard AI Advisor
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    Server-only `/api/insights` · Zero exposed keys
                  </p>
                </div>
              </div>

              {apiResponse?.mode === "gemini_live" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 ring-1 ring-inset ring-blue-600/20">
                  <CheckCircle2 className="h-3 w-3" />
                  Live Gemini ({apiResponse.modelUsed ?? "gemini-helium"})
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-900 ring-1 ring-inset ring-amber-600/25">
                  <KeyRound className="h-3 w-3 text-amber-700" />
                  Verified Example (Deterministic Fallback)
                </span>
              )}
            </div>

            {/* Grounded Context Pills */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              <span className="rounded-md bg-white px-2.5 py-1 font-mono-tabular text-[11px] text-[#041335] ring-1 ring-inset ring-slate-200">
                Combined: ₹1,50,000
              </span>
              <span className="rounded-md bg-white px-2.5 py-1 font-mono-tabular text-[11px] text-[#041335] ring-1 ring-inset ring-slate-200">
                Bills: ₹70,000
              </span>
              <span className="rounded-md bg-[#00B44C]/10 px-2.5 py-1 font-mono-tabular text-[11px] font-semibold text-[#007A38] ring-1 ring-inset ring-[#007A38]/20">
                Safe-to-Spend: ₹20,000
              </span>
            </div>

            {/* Conversation Bubble Pair */}
            <div className="mt-4 space-y-3">
              <div className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#041335] px-4 py-2.5 text-xs sm:text-sm font-medium text-white">
                  {activeQuestion}
                </div>
              </div>

              <div className="rounded-2xl rounded-tl-sm border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs">
                {loading ? (
                  <div className="space-y-2.5 animate-pulse">
                    <div className="h-4 w-3/4 rounded bg-slate-200" />
                    <div className="h-3 w-full rounded bg-slate-100" />
                    <div className="h-3 w-5/6 rounded bg-slate-100" />
                  </div>
                ) : apiResponse ? (
                  <div className="space-y-3">
                    <p className="text-sm font-semibold text-[#041335]">
                      {apiResponse.insight.headline}
                    </p>
                    <p className="text-xs sm:text-[13.5px] leading-relaxed text-[#334155]">
                      {apiResponse.insight.explanation}
                    </p>
                    <div className="rounded-xl border border-[#00B44C]/30 bg-[#00B44C]/[0.06] px-3.5 py-2.5 text-xs text-[#041335]">
                      <strong className="text-[#007A38]">
                        Recommended Next Step:{" "}
                      </strong>
                      {apiResponse.insight.actionableTip}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>

            {/* Custom Question Input */}
            <form onSubmit={handleCustomSubmit} className="mt-4 flex gap-2">
              <input
                type="text"
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                placeholder="Ask your own question about this demo budget..."
                aria-label="Ask FinGuard AI a custom question"
                className="h-10 flex-1 rounded-lg border border-slate-200 bg-white px-3.5 text-xs sm:text-sm text-[#041335] placeholder:text-slate-400 focus:border-[#007A38] focus:outline-none"
              />
              <button
                type="submit"
                disabled={loading || !customInput.trim()}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#041335] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#0a2158] disabled:opacity-50 cursor-pointer"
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
