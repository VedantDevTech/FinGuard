import { afterEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/insights/route";
import type { InsightRequestPayload } from "@/features/ai-insights/schemas/insight-schema";

const ORIGINAL_KEY = process.env.GEMINI_API_KEY;

const SAMPLE_PAYLOAD: InsightRequestPayload = {
  deterministicSnapshot: {
    activeCycleMonth: "2026-12",
    combinedBankBalanceFormatted: "₹1,50,000",
    protectedSavingsFormatted: "₹50,000",
    remainingUnpaidObligationsFormatted: "₹70,000",
    remainingSavingsGoalFormatted: "₹10,000",
    uncoveredCreditCommitmentsFormatted: "₹0",
    safeToSpendFormatted: "₹20,000",
    isShortfall: false,
    shortfallFormatted: "₹0",
    daysUntilNextSalary: 13,
    dailyAllowanceFormatted: "₹1,538",
    monthlySalaryFormatted: "₹1,15,000",
    topSpendingCategories: [
      {
        label: "E-Commerce & Apparel",
        amountFormatted: "₹8,000",
        sharePercent: 41.7,
        classification: "discretionary_want",
      },
    ],
    upcomingDueSoonTitles: ["Home Rent (₹25,000 due 2026-12-21)"],
    flaggedTransactionCount: 1,
  },
};

describe("POST /api/insights — Server-Only Gemini API Route", () => {
  afterEach(() => {
    if (ORIGINAL_KEY === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = ORIGINAL_KEY;
    }
  });

  it("Gracefully returns deterministic fallback and clear notice when GEMINI_API_KEY is missing", async () => {
    delete process.env.GEMINI_API_KEY;

    const req = new Request("http://localhost:3000/api/insights", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(SAMPLE_PAYLOAD),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.mode).toBe("missing_credentials");
    expect(body.configurationMessage).toContain("GEMINI_API_KEY");
    expect(body.insight.headline).toContain("₹20,000");
    expect(body.insight.focusArea).toBe("safe_to_spend_pacing");
  });

  it("Generates shortfall_recovery fallback guidance when deterministic snapshot indicates a shortfall", async () => {
    delete process.env.GEMINI_API_KEY;

    const shortfallPayload: InsightRequestPayload = {
      deterministicSnapshot: {
        ...SAMPLE_PAYLOAD.deterministicSnapshot,
        safeToSpendFormatted: "-₹5,000",
        isShortfall: true,
        shortfallFormatted: "₹5,000",
        dailyAllowanceFormatted: "₹0",
      },
    };

    const req = new Request("http://localhost:3000/api/insights", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(shortfallPayload),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.insight.focusArea).toBe("shortfall_recovery");
    expect(body.insight.headline).toContain("₹5,000");
  });

  it("Rejects invalid request payloads with HTTP 422 schema validation error", async () => {
    const req = new Request("http://localhost:3000/api/insights", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ invalid: true }),
    });

    const res = await POST(req);
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.mode).toBe("api_error");
  });
});
