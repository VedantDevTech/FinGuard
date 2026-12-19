"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Bot,
  KeyRound,
  RefreshCw,
  Send,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type {
  InsightApiResponse,
  InsightRequestPayload,
} from "@/features/ai-insights/schemas/insight-schema";
import { formatINR } from "@/features/finance/currency";
import type {
  CategorySpendSummary,
  FinancialLedgerState,
  SafeToSpendBreakdown,
} from "@/features/finance/types";

interface GeminiInsightCardProps {
  ledger: FinancialLedgerState;
  breakdown: SafeToSpendBreakdown;
  categories: CategorySpendSummary[];
  scope?: "demo" | "personal";
  getAuthToken?: () => Promise<string | null>;
}

const SUGGESTED_QUESTIONS = [
  "Why is my safe-to-spend balance at this level?",
  "How much can I safely spend per day until payday?",
  "Where did my discretionary money go this month?",
  "How can I protect my monthly savings goal?",
];

export function GeminiInsightCard({
  ledger,
  breakdown,
  categories,
  scope = "demo",
  getAuthToken,
}: GeminiInsightCardProps) {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<InsightApiResponse | null>(null);

  const deterministicSnapshot: InsightRequestPayload["deterministicSnapshot"] =
    useMemo(() => {
      const unpaidSoon = ledger.obligations
        .filter((o) => o.allocatedPaise - o.paidPaise > 0)
        .slice(0, 5)
        .map(
          (o) =>
            `${o.title} (${formatINR(o.allocatedPaise - o.paidPaise)} due ${o.dueDateIso})`
        );

      const flaggedCount = ledger.transactions.filter(
        (t) => t.riskStatus === "flagged_review"
      ).length;

      return {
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
        upcomingDueSoonTitles: unpaidSoon,
        flaggedTransactionCount: flaggedCount,
      };
    }, [ledger, breakdown, categories]);

  const fetchInsight = useCallback(
    async (customQuestion?: string) => {
      setLoading(true);
      try {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (scope === "personal" && getAuthToken) {
          const idToken = await getAuthToken();
          if (idToken) {
            headers.Authorization = `Bearer ${idToken}`;
          }
        }

        const res = await fetch("/api/insights", {
          method: "POST",
          headers,
          body: JSON.stringify({
            scope,
            userQuestion: customQuestion?.trim() || undefined,
            deterministicSnapshot,
          } satisfies InsightRequestPayload),
        });

        const data = (await res.json()) as InsightApiResponse;
        setResponse(data);
      } catch {
        setResponse({
          mode: "api_error",
          generatedAtIso: new Date().toISOString(),
          configurationMessage:
            "Could not reach /api/insights endpoint. Showing verified local calculation summary.",
          insight: {
            headline: `${deterministicSnapshot.safeToSpendFormatted} available after reservations`,
            explanation: `Out of ${deterministicSnapshot.combinedBankBalanceFormatted}, ${deterministicSnapshot.protectedSavingsFormatted} in protected savings and ${deterministicSnapshot.remainingUnpaidObligationsFormatted} in unpaid bills are reserved.`,
            actionableTip: `Pace discretionary spending within ${deterministicSnapshot.dailyAllowanceFormatted}/day until salary.`,
            focusArea: "safe_to_spend_pacing",
          },
        });
      } finally {
        setLoading(false);
      }
    },
    [deterministicSnapshot, getAuthToken, scope]
  );

  // Automatically fetch or refresh when key Safe-to-Spend figure changes
  useEffect(() => {
    void fetchInsight();
  }, [fetchInsight]);

  const handleQuestionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    void fetchInsight(question);
  };

  return (
    <Card
      id="section-ai-advisor"
      className="border-blue-200/90 bg-gradient-to-b from-blue-50/45 via-white to-white"
    >
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2563EB] text-white shadow-2xs">
            <Bot className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle>Gemini Financial Guardian</CardTitle>
              {response?.mode === "gemini_live" ? (
                <Badge variant="ai">
                  <Sparkles className="h-3 w-3" />
                  Live · {response.modelUsed ?? "gemini-helium"}
                </Badge>
              ) : response?.mode === "missing_credentials" ? (
                <Badge variant="amber">
                  <KeyRound className="h-3 w-3" />
                  Deterministic Fallback (No API Key)
                </Badge>
              ) : (
                <Badge variant="ai">Server-Grounded AI</Badge>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Deterministic TypeScript math · Zero hallucinated balances · Server-only SDK
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void fetchInsight(question || undefined)}
          disabled={loading}
          className="self-start sm:self-auto"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 text-blue-600 ${loading ? "animate-spin" : ""}`}
          />
          <span>{loading ? "Analyzing..." : "Refresh Insight"}</span>
        </Button>
      </CardHeader>

      <CardContent className="space-y-4">
        {response?.configurationMessage && (
          <div className="flex items-start gap-2.5 rounded-lg border border-blue-200/80 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-950">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
            <div>
              <p className="font-medium">{response.configurationMessage}</p>
            </div>
          </div>
        )}

        <div className="rounded-lg border border-slate-200/90 bg-white p-4 shadow-2xs">
          {loading && !response ? (
            <div className="space-y-2 animate-pulse">
              <div className="h-4 w-2/3 rounded bg-slate-200" />
              <div className="h-3 w-full rounded bg-slate-100" />
              <div className="h-3 w-5/6 rounded bg-slate-100" />
            </div>
          ) : response ? (
            <div className="space-y-2.5">
              <h4 className="text-sm font-semibold text-[#0B1528]">
                {response.insight.headline}
              </h4>
              <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed">
                {response.insight.explanation}
              </p>
              <div className="rounded-md bg-blue-50/70 px-3 py-2 text-xs text-blue-950 border border-blue-100">
                <span className="font-semibold text-blue-800">
                  Guardian Action:{" "}
                </span>
                {response.insight.actionableTip}
              </div>
            </div>
          ) : null}
        </div>

        {/* Interactive Grounded Question Bar */}
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => {
                  setQuestion(q);
                  void fetchInsight(q);
                }}
                className="rounded-full border border-blue-200/80 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-blue-400 hover:bg-blue-50/60 hover:text-blue-800 disabled:opacity-50 cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>

          <form onSubmit={handleQuestionSubmit} className="flex gap-2">
            <Input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask FinGuard AI about your salary, bills, or spending pace..."
              aria-label="Ask FinGuard AI a financial question"
              className="text-xs sm:text-sm"
            />
            <Button
              type="submit"
              variant="ai"
              size="default"
              disabled={loading || !question.trim()}
            >
              <Send className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Ask Gemini</span>
            </Button>
          </form>
        </div>
      </CardContent>
    </Card>
  );
}
