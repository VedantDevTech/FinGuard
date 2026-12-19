import { z } from "zod";

export const geminiFinancialInsightSchema = z.object({
  headline: z
    .string()
    .describe("Concise one-line headline summarizing the user's financial posture."),
  explanation: z
    .string()
    .describe(
      "2-3 clear, grounded sentences explaining the current Safe-to-Spend position using ONLY the supplied deterministic rupee figures."
    ),
  actionableTip: z
    .string()
    .describe(
      "One specific, practical step the user can take before their next salary credit."
    ),
  focusArea: z
    .enum([
      "safe_to_spend_pacing",
      "shortfall_recovery",
      "bill_readiness",
      "discretionary_control",
      "savings_momentum",
    ])
    .describe("Primary theme of this financial insight."),
});

export type GeminiFinancialInsight = z.infer<typeof geminiFinancialInsightSchema>;

export const insightRequestPayloadSchema = z.object({
  scope: z.enum(["demo", "personal"]).optional().default("demo"),
  userQuestion: z.string().trim().max(240).optional(),
  deterministicSnapshot: z.object({
    activeCycleMonth: z.string(),
    combinedBankBalanceFormatted: z.string(),
    protectedSavingsFormatted: z.string(),
    remainingUnpaidObligationsFormatted: z.string(),
    remainingSavingsGoalFormatted: z.string(),
    uncoveredCreditCommitmentsFormatted: z.string(),
    safeToSpendFormatted: z.string(),
    isShortfall: z.boolean(),
    shortfallFormatted: z.string(),
    daysUntilNextSalary: z.number().int().positive(),
    dailyAllowanceFormatted: z.string(),
    monthlySalaryFormatted: z.string(),
    topSpendingCategories: z
      .array(
        z.object({
          label: z.string(),
          amountFormatted: z.string(),
          sharePercent: z.number(),
          classification: z.enum(["essential_need", "discretionary_want"]),
        })
      )
      .max(6),
    upcomingDueSoonTitles: z.array(z.string()).max(6),
    flaggedTransactionCount: z.number().int().min(0),
  }),
});

export type InsightRequestPayload = z.input<typeof insightRequestPayloadSchema>;

export interface InsightApiResponse {
  mode: "gemini_live" | "missing_credentials" | "api_error";
  modelUsed?: string;
  generatedAtIso: string;
  configurationMessage?: string;
  insight: GeminiFinancialInsight;
}
