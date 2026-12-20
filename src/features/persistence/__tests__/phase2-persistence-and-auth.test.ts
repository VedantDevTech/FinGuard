import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { rupeesToPaise } from "@/features/finance/currency";
import { calculateSafeToSpend } from "@/features/finance/engine/safe-to-spend";
import {
  assertOwnerUid,
  compileOnboardingDraftToLedger,
  createEmptyUserLedger,
} from "@/features/persistence/firestore-ledger-service";
import {
  lastFourDigitsSchema,
  type OnboardingDraft,
} from "@/features/persistence/schemas";
import * as firebaseAdminModule from "@/lib/firebase/admin";
import { GET as getAuthSession } from "@/app/api/auth/session/route";
import { POST as postInsights } from "@/app/api/insights/route";

function buildBaseOnboardingDraft(
  overrides: Partial<OnboardingDraft> = {}
): OnboardingDraft {
  return {
    currentStep: 7,
    displayName: "Ananya Deshmukh",
    city: "Pune",
    occupation: "Product Manager",
    employmentType: "salaried",
    preferredLanguage: "en",
    currency: "INR",
    financialPriorities: ["protect_emergency_savings", "pay_bills_on_time"],
    monthlySalaryRupees: 100_000,
    salaryCreditDay: 1,
    expectedNextSalaryDateIso: "2027-01-01",
    additionalIncomeLabel: "Advisory Retainer",
    additionalMonthlyIncomeRupees: 0,
    accounts: [
      {
        id: "acc-hdfc-1",
        bankName: "HDFC Bank",
        nickname: "Primary Salary Account",
        accountType: "salary_savings",
        lastFourDigits: "4821",
        currentBalanceRupees: 100_000,
        protectedSavingsRupees: 20_000,
        isPrimarySalary: true,
        hasDebitCard: true,
        debitCardNetwork: "Visa",
        debitCardLastFour: "9102",
      },
      {
        id: "acc-sbi-2",
        bankName: "State Bank of India",
        nickname: "Emergency Reserve",
        accountType: "savings",
        lastFourDigits: "7734",
        currentBalanceRupees: 30_000,
        protectedSavingsRupees: 30_000,
        isPrimarySalary: false,
        hasDebitCard: false,
      },
      {
        id: "acc-icici-3",
        bankName: "ICICI Bank",
        nickname: "Secondary Savings",
        accountType: "savings",
        lastFourDigits: "1190",
        currentBalanceRupees: 20_000,
        protectedSavingsRupees: 0,
        isPrimarySalary: false,
        hasDebitCard: false,
      },
    ],
    cashOnHandRupees: 0,
    cashTrackingEnabled: false,
    expenses: [
      {
        id: "exp-rent",
        title: "House Rent",
        category: "rent",
        amountRupees: 25_000,
        dueDateIso: "2026-12-25",
        recurrence: "monthly",
        paymentAccountId: "acc-hdfc-1",
        isPaidThisCycle: false,
      },
      {
        id: "exp-groceries",
        title: "Groceries & Provisions",
        category: "groceries",
        amountRupees: 10_000,
        dueDateIso: "2026-12-28",
        recurrence: "monthly",
        paymentAccountId: "acc-hdfc-1",
        isPaidThisCycle: false,
      },
      {
        id: "exp-utilities",
        title: "Electricity & Utilities",
        category: "electricity",
        amountRupees: 4_000,
        dueDateIso: "2026-12-22",
        recurrence: "monthly",
        paymentAccountId: "acc-hdfc-1",
        isPaidThisCycle: false,
      },
      {
        id: "exp-transport",
        title: "Metro & Fuel",
        category: "transportation",
        amountRupees: 5_000,
        dueDateIso: "2026-12-28",
        recurrence: "monthly",
        paymentAccountId: "acc-hdfc-1",
        isPaidThisCycle: false,
      },
      {
        id: "exp-insurance",
        title: "Health Insurance",
        category: "insurance",
        amountRupees: 3_000,
        dueDateIso: "2026-12-26",
        recurrence: "monthly",
        paymentAccountId: "acc-hdfc-1",
        isPaidThisCycle: false,
      },
      {
        id: "exp-telecom",
        title: "Fiber & Mobile",
        category: "telecom",
        amountRupees: 1_000,
        dueDateIso: "2026-12-24",
        recurrence: "monthly",
        paymentAccountId: "acc-hdfc-1",
        isPaidThisCycle: false,
      },
      {
        id: "exp-other",
        title: "Household Essentials",
        category: "other_essential",
        amountRupees: 2_000,
        dueDateIso: "2026-12-29",
        recurrence: "monthly",
        paymentAccountId: "acc-hdfc-1",
        isPaidThisCycle: false,
      },
    ],
    creditCards: [
      {
        id: "cc-icici-1",
        issuerName: "ICICI Bank",
        cardName: "Coral RuPay",
        network: "RuPay",
        lastFourDigits: "6612",
        creditLimitRupees: 200_000,
        outstandingBalanceRupees: 5_000,
        minimumDueRupees: 500,
        statementDay: 15,
        dueDateIso: "2026-12-27",
      },
    ],
    loans: [
      {
        id: "loan-bajaj-1",
        loanType: "Two-Wheeler / Personal Loan",
        lenderName: "Bajaj Finserv",
        outstandingPrincipalRupees: 180_000,
        monthlyEmiRupees: 15_000,
        interestRatePercent: 10.5,
        remainingTenureMonths: 14,
        nextDueDateIso: "2026-12-26",
      },
    ],
    monthlySavingsTargetRupees: 10_000,
    goals: [
      {
        id: "goal-emergency",
        title: "6-Month Emergency Fund",
        category: "emergency_fund",
        targetAmountRupees: 300_000,
        existingSavingsRupees: 50_000,
        monthlyContributionRupees: 10_000,
        targetDateIso: "2028-06-01",
      },
    ],
    ...overrides,
  };
}

describe("Phase 2 — Persistence Security, Onboarding Compiler & Auth Guards", () => {
  describe("Cross-User UID Isolation & Sensitive Input Validation", () => {
    it("enforces strict UID matching in assertOwnerUid and blocks cross-user access", () => {
      expect(assertOwnerUid("uid-alice-123", "uid-alice-123")).toBe(
        "uid-alice-123"
      );

      expect(() => assertOwnerUid("uid-alice-123", "uid-bob-999")).toThrow(
        "Unauthorized user scope access denied."
      );
      expect(() => assertOwnerUid(null, "uid-alice-123")).toThrow(
        "Unauthorized user scope access denied."
      );
      expect(() => assertOwnerUid(undefined, "uid-alice-123")).toThrow(
        "Unauthorized user scope access denied."
      );
      expect(() => assertOwnerUid("   ", "uid-alice-123")).toThrow(
        "Unauthorized user scope access denied."
      );
    });

    it("rejects full 12/16-digit account or card numbers in lastFourDigitsSchema", () => {
      expect(lastFourDigitsSchema.safeParse("4821").success).toBe(true);
      expect(lastFourDigitsSchema.safeParse("4111222233334444").success).toBe(
        false
      );
      expect(lastFourDigitsSchema.safeParse("123").success).toBe(false);
      expect(lastFourDigitsSchema.safeParse("ABCD").success).toBe(false);
    });
  });

  describe("7-Step Onboarding Draft -> Integer-Paise Ledger Compiler", () => {
    it("compiles multi-account onboarding to exact ₹20,000 Safe-to-Spend without adding salary twice or counting unused credit limits", () => {
      const draft = buildBaseOnboardingDraft();
      const ledger = compileOnboardingDraftToLedger(draft);
      const breakdown = calculateSafeToSpend(ledger);

      // Combined balance = ₹1,00,000 + ₹30,000 + ₹20,000 = ₹1,50,000 (salary is NOT added again)
      expect(breakdown.combinedBankBalancePaise).toBe(rupeesToPaise(150_000));

      // All manually entered accounts are clearly labeled manual_ledger, never simulated/live bank API
      expect(
        ledger.accounts.every((a) => a.integrationStatus === "manual_ledger")
      ).toBe(true);

      // Protected savings: ₹50,000 across accounts AND ₹50,000 listed in emergency fund existing savings -> NOT double-counted (₹50,000)
      expect(breakdown.protectedSavingsPaise).toBe(rupeesToPaise(50_000));

      // Essential obligations: ₹50,000 (bills) + ₹5,000 (ICICI card statement due) + ₹15,000 (Bajaj EMI) = ₹70,000
      expect(breakdown.remainingUnpaidObligationsPaise).toBe(
        rupeesToPaise(70_000)
      );

      // Card statement due is already linked in obligations -> uncoveredCreditCommitmentsPaise = 0
      expect(breakdown.uncoveredCreditCommitmentsPaise).toBe(0);

      // Monthly savings goal = ₹10,000
      expect(breakdown.remainingSavingsReservationPaise).toBe(
        rupeesToPaise(10_000)
      );

      // Safe-to-Spend = ₹1,50,000 - ₹50,000 - ₹70,000 - ₹10,000 = ₹20,000 (₹2,00,000 credit limit ignored)
      expect(breakdown.safeToSpendPaise).toBe(rupeesToPaise(20_000));
      expect(breakdown.isShortfall).toBe(false);
    });

    it("prevents duplicate counting of loan EMIs already recorded under Step 4 monthly expenses and deduplicates repeated accounts/cards", () => {
      const base = buildBaseOnboardingDraft();
      const draftWithDuplicates: OnboardingDraft = {
        ...base,
        accounts: [
          ...base.accounts,
          // Duplicate account with identical bank, last 4 digits, and account type
          { ...base.accounts[0]!, id: "acc-hdfc-dup" },
        ],
        creditCards: [
          ...base.creditCards,
          // Duplicate credit card with identical issuer and last 4 digits
          { ...base.creditCards[0]!, id: "cc-icici-dup" },
        ],
        expenses: [
          ...base.expenses,
          // User already entered Bajaj Finserv EMI of ₹15,000 in Step 4 monthly expenses
          {
            id: "exp-bajaj-emi-manual",
            title: "Bajaj Finserv EMI",
            category: "other_essential",
            amountRupees: 15_000,
            dueDateIso: "2026-12-26",
            recurrence: "monthly",
            paymentAccountId: "acc-hdfc-1",
            isPaidThisCycle: false,
          },
        ],
      };

      const ledger = compileOnboardingDraftToLedger(draftWithDuplicates);
      const breakdown = calculateSafeToSpend(ledger);

      expect(ledger.accounts).toHaveLength(3);
      expect(ledger.creditCards).toHaveLength(1);
      // Obligations must remain ₹70,000, NOT ₹85,000
      expect(breakdown.remainingUnpaidObligationsPaise).toBe(
        rupeesToPaise(70_000)
      );
      expect(breakdown.safeToSpendPaise).toBe(rupeesToPaise(20_000));
    });

    it("detects a negative Safe-to-Spend shortfall when commitments exceed liquid bank balances and produces an empty ledger cleanly for new users", () => {
      const shortfallDraft = buildBaseOnboardingDraft({
        monthlySavingsTargetRupees: 35_000,
      });
      const shortfallLedger = compileOnboardingDraftToLedger(shortfallDraft);
      const shortfallBreakdown = calculateSafeToSpend(shortfallLedger);

      // ₹1,50,000 - ₹50,000 - ₹70,000 - ₹35,000 = -₹5,000 shortfall
      expect(shortfallBreakdown.safeToSpendPaise).toBe(rupeesToPaise(-5_000));
      expect(shortfallBreakdown.isShortfall).toBe(true);
      expect(shortfallBreakdown.shortfallAmountPaise).toBe(
        rupeesToPaise(5_000)
      );

      // Empty ledger for a user who hasn't added accounts yet never injects synthetic demo balances
      const emptyLedger = createEmptyUserLedger("New User");
      const emptyBreakdown = calculateSafeToSpend(emptyLedger);
      expect(emptyLedger.accounts).toHaveLength(0);
      expect(emptyBreakdown.combinedBankBalancePaise).toBe(0);
      expect(emptyBreakdown.safeToSpendPaise).toBe(0);
    });
  });

  describe("Server-Side Firebase ID Token Protection on API Routes", () => {
    const originalEnv = { ...process.env };

    beforeEach(() => {
      process.env = {
        ...originalEnv,
        FIREBASE_PROJECT_ID: "finguard-c7d39",
      };
      delete process.env.GEMINI_API_KEY;
    });

    afterEach(() => {
      vi.restoreAllMocks();
      process.env = { ...originalEnv };
    });

    it("returns 401 from GET /api/auth/session without a valid Bearer token and 200 when verified", async () => {
      const unauthReq = new Request("http://localhost:3000/api/auth/session", {
        method: "GET",
      });
      const unauthRes = await getAuthSession(unauthReq);
      expect(unauthRes.status).toBe(401);

      vi.spyOn(firebaseAdminModule, "verifyFirebaseIdToken").mockResolvedValue({
        uid: "verified-user-uid-77",
        aud: "finguard-c7d39",
        iss: "https://securetoken.google.com/finguard-c7d39",
        auth_time: 1700000000,
        exp: 1900000000,
        iat: 1700000000,
        sub: "verified-user-uid-77",
        email: "ananya@example.com",
        email_verified: true,
        name: "Ananya Deshmukh",
        firebase: { identities: {}, sign_in_provider: "google.com" },
      });

      const authReq = new Request("http://localhost:3000/api/auth/session", {
        method: "GET",
        headers: {
          Authorization: "Bearer valid-mock-id-token",
        },
      });
      const authRes = await getAuthSession(authReq);
      expect(authRes.status).toBe(200);
      const body = (await authRes.json()) as {
        authenticated: boolean;
        firebaseProjectId: string;
        user: { uid: string; email: string | null };
      };
      expect(body.authenticated).toBe(true);
      expect(body.firebaseProjectId).toBe("finguard-c7d39");
      expect(body.user.uid).toBe("verified-user-uid-77");
    });

    it("protects POST /api/insights when scope='personal' (401 without token, 200 with verified token) while keeping scope='demo' accessible", async () => {
      const sampleSnapshot = {
        activeCycleMonth: "2026-12",
        combinedBankBalanceFormatted: "₹1,50,000",
        protectedSavingsFormatted: "₹50,000",
        remainingUnpaidObligationsFormatted: "₹70,000",
        remainingSavingsGoalFormatted: "₹10,000",
        uncoveredCreditCommitmentsFormatted: "₹0",
        safeToSpendFormatted: "₹20,000",
        isShortfall: false,
        shortfallFormatted: "₹0",
        daysUntilNextSalary: 12,
        dailyAllowanceFormatted: "₹1,667",
        monthlySalaryFormatted: "₹1,00,000",
        topSpendingCategories: [],
        upcomingDueSoonTitles: ["House Rent"],
        flaggedTransactionCount: 0,
      };

      // 1. Personal scope WITHOUT Authorization header -> 401
      const unauthPersonalReq = new Request(
        "http://localhost:3000/api/insights",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scope: "personal",
            deterministicSnapshot: sampleSnapshot,
          }),
        }
      );
      const unauthPersonalRes = await postInsights(unauthPersonalReq);
      expect(unauthPersonalRes.status).toBe(401);

      // 2. Demo scope WITHOUT Authorization header -> 200 (independent /demo route)
      const demoReq = new Request("http://localhost:3000/api/insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "demo",
          deterministicSnapshot: sampleSnapshot,
        }),
      });
      const demoRes = await postInsights(demoReq);
      expect(demoRes.status).toBe(200);

      // 3. Personal scope WITH verified Firebase ID token -> 200
      vi.spyOn(firebaseAdminModule, "verifyFirebaseIdToken").mockResolvedValue({
        uid: "verified-user-uid-77",
        aud: "finguard-c7d39",
        iss: "https://securetoken.google.com/finguard-c7d39",
        auth_time: 1700000000,
        exp: 1900000000,
        iat: 1700000000,
        sub: "verified-user-uid-77",
        email_verified: true,
        firebase: { identities: {}, sign_in_provider: "google.com" },
      });

      const authPersonalReq = new Request(
        "http://localhost:3000/api/insights",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer valid-mock-id-token",
          },
          body: JSON.stringify({
            scope: "personal",
            deterministicSnapshot: sampleSnapshot,
          }),
        }
      );
      const authPersonalRes = await postInsights(authPersonalReq);
      expect(authPersonalRes.status).toBe(200);
    });
  });
});
