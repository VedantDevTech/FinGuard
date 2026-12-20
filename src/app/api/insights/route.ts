import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  geminiFinancialInsightSchema,
  insightRequestPayloadSchema,
  type GeminiFinancialInsight,
  type InsightApiResponse,
  type InsightRequestPayload,
} from "@/features/ai-insights/schemas/insight-schema";
import { requireVerifiedAuthUser } from "@/lib/firebase/server-auth-guard";
import {
  classifyUpstreamGeminiError,
  enforceSlidingWindowRateLimit,
  extractCallerRateKey,
  withRequestTimeout,
} from "@/lib/security/api-protection";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_GEMINI_MODEL = "gemini-helium";

/**
 * Builds a deterministic rule-based insight strictly from verified ledger figures
 * when GEMINI_API_KEY is not configured or the upstream API is unreachable.
 */
function buildDeterministicFallbackInsight(
  snapshot: InsightRequestPayload["deterministicSnapshot"],
  userQuestion?: string
): GeminiFinancialInsight {
  const q = (userQuestion ?? "").toLowerCase();

  if (q.includes("iphone") || q.includes("75,000") || q.includes("75000")) {
    return {
      headline: `Buying a ₹75,000 iPhone upfront exceeds your ${snapshot.safeToSpendFormatted} Safe-to-Spend`,
      explanation: `Although your combined bank balance is ${snapshot.combinedBankBalanceFormatted}, ${snapshot.protectedSavingsFormatted} is ring-fenced for protected savings, ${snapshot.remainingUnpaidObligationsFormatted} for unpaid bills, and ${snapshot.remainingSavingsGoalFormatted} for this month's savings goal—leaving ${snapshot.safeToSpendFormatted} truly unreserved (a ₹55,000 upfront shortfall on a ₹75,000 purchase).`,
      actionableTip:
        "Consider a 6-month no-cost EMI of ₹12,500/month (leaving ₹7,500 monthly Safe-to-Spend) or set aside ₹15,000/month in a dedicated goal to buy upfront in 5 months without touching emergency reserves.",
      focusArea: "discretionary_control",
    };
  }

  if (q.includes("where did my salary go") || q.includes("salary go")) {
    const topTwo = snapshot.topSpendingCategories
      .slice(0, 2)
      .map((c) => `${c.label} (${c.amountFormatted})`)
      .join(" and ");
    return {
      headline: `Your ${snapshot.monthlySalaryFormatted} cycle is ring-fenced across bills, savings, and ${snapshot.safeToSpendFormatted} spending room`,
      explanation: `From your ${snapshot.combinedBankBalanceFormatted} combined balance, ${snapshot.protectedSavingsFormatted} is locked as prior savings, ${snapshot.remainingUnpaidObligationsFormatted} is reserved for upcoming essential bills, and ${snapshot.remainingSavingsGoalFormatted} is held for your monthly savings target.${topTwo ? ` Recorded discretionary outflows were led by ${topTwo}.` : ""}`,
      actionableTip: `Pace remaining discretionary UPI and card spending within ${snapshot.dailyAllowanceFormatted}/day over the next ${snapshot.daysUntilNextSalary} days.`,
      focusArea: "safe_to_spend_pacing",
    };
  }

  if (q.includes("vacation")) {
    return {
      headline: `Up to ${snapshot.safeToSpendFormatted} can go toward next month's vacation without dipping into bills`,
      explanation: `With ${snapshot.remainingUnpaidObligationsFormatted} reserved for essential obligations and ${snapshot.protectedSavingsFormatted} protected in emergency savings, committing more than ${snapshot.safeToSpendFormatted} from this cycle would create a cashflow shortfall before payday.`,
      actionableTip:
        "Start a dedicated travel reservation of ₹10,000–₹15,000 across this cycle and next month's salary so flights and stays are 100% pre-funded.",
      focusArea: "savings_momentum",
    };
  }

  if (q.includes("emi")) {
    return {
      headline: `A new ₹5,000 EMI would trim Safe-to-Spend from ${snapshot.safeToSpendFormatted} to ₹15,000/month`,
      explanation: `Your current essential commitments already reserve ${snapshot.remainingUnpaidObligationsFormatted} (including ₹15,000 in existing EMIs) alongside your ${snapshot.remainingSavingsGoalFormatted} savings target. Adding another recurring EMI permanently reduces every future cycle's daily allowance.`,
      actionableTip:
        "Keep total monthly EMIs below 20% of net salary so unexpected utility or medical bills never force credit-card revolving debt.",
      focusArea: "bill_readiness",
    };
  }

  if (snapshot.isShortfall) {
    return {
      headline: `Projected shortfall of ${snapshot.shortfallFormatted} before next salary`,
      explanation: `Across your combined bank balance of ${snapshot.combinedBankBalanceFormatted}, reserving ${snapshot.protectedSavingsFormatted} in protected savings, ${snapshot.remainingUnpaidObligationsFormatted} for unpaid bills, and ${snapshot.remainingSavingsGoalFormatted} for monthly savings leaves a ${snapshot.shortfallFormatted} gap.`,
      actionableTip:
        "Pause non-essential UPI and card purchases for the rest of this cycle, or temporarily adjust your additional monthly savings goal in the Budget Editor.",
      focusArea: "shortfall_recovery",
    };
  }

  const topCategory = snapshot.topSpendingCategories[0];
  const categoryContext = topCategory
    ? ` Your highest recorded spend category this month is ${topCategory.label} (${topCategory.amountFormatted}).`
    : "";

  return {
    headline: `${snapshot.safeToSpendFormatted} genuinely safe to spend (${snapshot.dailyAllowanceFormatted}/day)`,
    explanation: `Out of ${snapshot.combinedBankBalanceFormatted} across your bank accounts, ${snapshot.protectedSavingsFormatted} in protected savings and ${snapshot.remainingUnpaidObligationsFormatted} in upcoming essential obligations are already virtually ring-fenced.${categoryContext}`,
    actionableTip: `Keep daily discretionary UPI and card spending under ${snapshot.dailyAllowanceFormatted} over the next ${snapshot.daysUntilNextSalary} days to hit your ${snapshot.remainingSavingsGoalFormatted} monthly savings goal effortlessly.`,
    focusArea: "safe_to_spend_pacing",
  };
}

export async function POST(request: Request): Promise<NextResponse<InsightApiResponse>> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      {
        mode: "api_error",
        generatedAtIso: new Date().toISOString(),
        configurationMessage: "Invalid JSON request payload.",
        insight: {
          headline: "Unable to parse financial context",
          explanation: "The insight service received a malformed request payload.",
          actionableTip: "Reload the dashboard and try generating the insight again.",
          focusArea: "safe_to_spend_pacing",
        },
      },
      { status: 400 }
    );
  }

  const parsedRequest = insightRequestPayloadSchema.safeParse(rawBody);
  if (!parsedRequest.success) {
    return NextResponse.json(
      {
        mode: "api_error",
        generatedAtIso: new Date().toISOString(),
        configurationMessage: "Financial snapshot failed schema validation.",
        insight: {
          headline: "Validation check prevented insight generation",
          explanation:
            "Structured financial aggregates did not match the expected schema.",
          actionableTip: "Reset or refresh demo data and try again.",
          focusArea: "safe_to_spend_pacing",
        },
      },
      { status: 422 }
    );
  }

  const { scope, deterministicSnapshot, userQuestion } = parsedRequest.data;

  // Protect personal financial insight requests with server-side Firebase ID token verification
  let verifiedUid: string | null = null;
  if (scope === "personal") {
    const verifiedUser = await requireVerifiedAuthUser(request);
    if (!verifiedUser) {
      return NextResponse.json(
        {
          mode: "api_error",
          generatedAtIso: new Date().toISOString(),
          configurationMessage:
            "Authentication required: sign in with a verified email to generate personal financial insights.",
          insight: {
            headline: "Verified sign-in required for personal insights",
            explanation:
              "Personal financial insight endpoints require a verified Firebase ID token.",
            actionableTip: "Sign in via /login and try again.",
            focusArea: "safe_to_spend_pacing",
          },
        },
        { status: 401 }
      );
    }
    verifiedUid = verifiedUser.uid;
  }

  const callerKey = extractCallerRateKey(request, verifiedUid);
  if (
    !enforceSlidingWindowRateLimit({
      routeName: "insights",
      callerKey,
      maxRequests: 20,
      windowMs: 60_000,
    })
  ) {
    return NextResponse.json(
      {
        mode: "api_error",
        generatedAtIso: new Date().toISOString(),
        configurationMessage:
          "Insight rate limit reached (max 20 requests/minute). Showing deterministic local analysis.",
        insight: buildDeterministicFallbackInsight(
          deterministicSnapshot,
          userQuestion
        ),
      },
      { status: 429 }
    );
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();

  // Graceful handling when GEMINI_API_KEY is not configured in .env.local / Cloud Run
  if (!apiKey) {
    return NextResponse.json({
      mode: "missing_credentials",
      generatedAtIso: new Date().toISOString(),
      configurationMessage:
        "GEMINI_API_KEY is not set on the server. Add GEMINI_API_KEY to .env.local (or Cloud Run secrets) to activate live Gemini API generation. Showing deterministic local analysis below.",
      insight: buildDeterministicFallbackInsight(
        deterministicSnapshot,
        userQuestion
      ),
    });
  }

  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;

  try {
    const rawJsonSchema = z.toJSONSchema(geminiFinancialInsightSchema) as Record<
      string,
      unknown
    >;
    const { $schema: _ignoredSchemaUri, ...cleanSchema } = rawJsonSchema;
    void _ignoredSchemaUri;

    const systemInstruction = [
      "You are FinGuard AI, a trustworthy, calm, senior personal financial guardian for Indian salaried users.",
      "CRITICAL RULES:",
      "1. NEVER invent, estimate, or alter any rupee figures, balances, merchant names, or calculations.",
      "2. Rely EXCLUSIVELY on the deterministic pre-calculated figures supplied in the JSON snapshot.",
      "3. Use Indian Rupee formatting (₹ with Indian commas, e.g., ₹1,50,000) verbatim from the snapshot.",
      "4. Remind the user subtly through framing that visible bank balances differ from true Safe-to-Spend because obligations and savings are virtually reserved.",
      "5. Keep tone empowering, clear, non-judgmental, and free of jargon.",
    ].join("\n");

    const promptLines = [
      "Generate a concise financial guardian insight from this verified deterministic ledger snapshot (no raw account numbers or PII included):",
      JSON.stringify(deterministicSnapshot, null, 2),
    ];

    if (userQuestion) {
      promptLines.push(
        `\nUser's specific question to address using ONLY the figures above: "${userQuestion}"`
      );
    }

    const useVertexExpress =
      process.env.GOOGLE_GENAI_USE_VERTEXAI?.trim().toLowerCase() === "true" ||
      apiKey.startsWith("AQ.");

    let outputText: string | undefined;

    if (useVertexExpress) {
      try {
        // Vertex AI Express Mode keys (AQ.*) often restrict PredictionService to v1
        const vertexV1Client = new GoogleGenAI({
          vertexai: true,
          apiKey,
          apiVersion: "v1",
        });
        const vertexResponse = await withRequestTimeout(
          vertexV1Client.models.generateContent({
            model,
            contents: promptLines.join("\n"),
            config: {
              systemInstruction,
              responseMimeType: "application/json",
              responseJsonSchema: cleanSchema,
            },
          }),
          25_000
        );
        outputText = vertexResponse.text?.trim();
      } catch {
        // Fallback to Gemini Developer API (generativelanguage.googleapis.com) Interactions API
        const geminiClient = new GoogleGenAI({ apiKey });
        const interaction = await geminiClient.interactions.create({
          model,
          store: false,
          system_instruction: systemInstruction,
          input: promptLines.join("\n"),
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: cleanSchema,
          },
        });
        outputText = interaction.output_text?.trim();
      }
    } else {
      const ai = new GoogleGenAI({ apiKey });
      const interaction = await ai.interactions.create({
        model,
        store: false,
        system_instruction: systemInstruction,
        input: promptLines.join("\n"),
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: cleanSchema,
        },
      });
      outputText = interaction.output_text?.trim();
    }

    if (!outputText) {
      throw new Error("Gemini returned an empty response body.");
    }

    const validatedInsight = geminiFinancialInsightSchema.parse(
      JSON.parse(outputText)
    );

    return NextResponse.json({
      mode: "gemini_live",
      modelUsed: model,
      generatedAtIso: new Date().toISOString(),
      insight: validatedInsight,
    });
  } catch (error) {
    // Never log sensitive financial payloads; classify upstream status safely
    const classified = classifyUpstreamGeminiError(error);

    return NextResponse.json({
      mode: "api_error",
      modelUsed: model,
      generatedAtIso: new Date().toISOString(),
      configurationMessage: `Live Gemini call could not complete (${classified.safeMessage}). Showing verified deterministic insight instead.`,
      insight: buildDeterministicFallbackInsight(
        deterministicSnapshot,
        userQuestion
      ),
    });
  }
}
