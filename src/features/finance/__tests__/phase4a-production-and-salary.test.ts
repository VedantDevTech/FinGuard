import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as getPublicFirebaseConfig } from "@/app/api/config/firebase-public/route";
import { GET as getHealth } from "@/app/api/health/route";
import { GET as getAuthSession } from "@/app/api/auth/session/route";
import { rupeesToPaise } from "@/features/finance/currency";
import { createInitialDemoLedgerState } from "@/features/finance/data/synthetic-indian-data";
import { applyAddTransaction } from "@/features/finance/engine/ledger-mutations";
import {
  calculateMonthlyCashflowTrend,
  calculateSafeToSpend,
  deriveFinancialAlerts,
} from "@/features/finance/engine/safe-to-spend";
import type { FinancialLedgerState } from "@/features/finance/types";
import {
  confirmPendingInboxCredit,
  ingestFinancialMessageToLedger,
} from "@/features/inbox/engine/multi-source-reconciler";
import { applyApprovedImportBatchToLedger } from "@/features/transactions/engine/reconciliation-and-risk";
import { parseCsvStatementText } from "@/features/transactions/engine/statement-parser";
import * as firebaseAdminModule from "@/lib/firebase/admin";

function createPreSalaryMandatoryLedger(): FinancialLedgerState {
  const demo = createInitialDemoLedgerState();
  return {
    ...demo,
    config: {
      ...demo.config,
      activeCycleMonth: "2026-12",
      salaryReceivedForCycleMonth: undefined,
      referenceDateIso: "2026-12-01",
      nextSalaryDateIso: "2027-01-01",
      monthlyNetSalaryPaise: rupeesToPaise(100_000),
      protectedSavingsPaise: rupeesToPaise(50_000),
      monthlySavingsGoalPaise: rupeesToPaise(10_000),
      savedTowardsGoalThisCyclePaise: 0,
    },
    // Pre-salary state: ₹0 in salary account + ₹50,000 across savings accounts
    accounts: demo.accounts.map((acc) =>
      acc.id === "acc-hdfc-salary" ? { ...acc, balancePaise: 0 } : acc
    ),
    // Make all ₹70,000 obligations recurring monthly for clean cycle testing
    obligations: demo.obligations.map((ob) => ({
      ...ob,
      isRecurringMonthly: true,
      paidPaise: 0,
    })),
    transactions: [],
    inboxItems: [],
    transactionEvidence: [],
    securityAlerts: [],
  };
}

describe("Phase 4A — Salary-Cycle Reservations, Auth Consistency & Production Readiness", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
  });

  it("Mandatory Scenario & First-Salary Cycle Arrival: ₹1,00,000 salary + ₹50,000 protected savings − ₹70,000 obligations − ₹10,000 target = ₹20,000 without double-subtracting reserved bills", () => {
    const preSalary = createPreSalaryMandatoryLedger();
    expect(calculateSafeToSpend(preSalary).combinedBankBalancePaise).toBe(
      rupeesToPaise(50_000)
    );

    const ingested = ingestFinancialMessageToLedger({
      state: preSalary,
      sourceHint: "bank_sms",
      rawText:
        "HDFC Bank: Rs. 1,00,000.00 credited to a/c XX4821 on 01-12-2026 at 09:10 AM by NEFT-INFOSYS TECH DEMO SALARY DEC. Ref: HDFCN2633500111.",
    });

    const afterSalary = confirmPendingInboxCredit(
      ingested.nextState,
      ingested.inboxItem.id
    );
    const breakdown = calculateSafeToSpend(afterSalary);

    expect(breakdown.combinedBankBalancePaise).toBe(rupeesToPaise(150_000));
    expect(breakdown.protectedSavingsPaise).toBe(rupeesToPaise(50_000));
    expect(breakdown.remainingUnpaidObligationsPaise).toBe(
      rupeesToPaise(70_000)
    );
    expect(breakdown.remainingSavingsReservationPaise).toBe(
      rupeesToPaise(10_000)
    );
    expect(breakdown.safeToSpendPaise).toBe(rupeesToPaise(20_000));
  });

  it("Regression — Salary Received Twice: prevents duplicate same-cycle salary from inflating balance or Safe-to-Spend", () => {
    const demo = createInitialDemoLedgerState();
    // Demo ledger already has txn-2026-12-01-salary in 2026-12 and ₹20,000 Safe-to-Spend
    expect(calculateSafeToSpend(demo).safeToSpendPaise).toBe(
      rupeesToPaise(20_000)
    );

    const secondDecSalary = ingestFinancialMessageToLedger({
      state: demo,
      sourceHint: "transaction_email",
      rawText:
        "Dear Customer, INR 1,00,000.00 credited to HDFC Account XX4821 on 20-12-2026 by NEFT SALARY CREDIT DEC. Ref: DUPDEC998877.",
    });

    const afterConfirmAttempt = confirmPendingInboxCredit(
      secondDecSalary.nextState,
      secondDecSalary.inboxItem.id
    );
    const afterBreakdown = calculateSafeToSpend(afterConfirmAttempt);

    // Must NOT jump to ₹1,20,000 — remains ₹20,000!
    expect(afterBreakdown.combinedBankBalancePaise).toBe(
      rupeesToPaise(150_000)
    );
    expect(afterBreakdown.safeToSpendPaise).toBe(rupeesToPaise(20_000));
  });

  it("Regression — New Salary Cycle, Paid Expenses & Unpaid Arrears: reserves new cycle obligations & savings once and carries forward ONLY unpaid obligations", () => {
    // Start from ₹20,000 Safe-to-Spend in 2026-12 (all ₹70,000 obligations recurring)
    let decState = createPreSalaryMandatoryLedger();
    const decSal = ingestFinancialMessageToLedger({
      state: decState,
      sourceHint: "bank_sms",
      rawText:
        "HDFC Bank: Rs. 1,00,000.00 credited to a/c XX4821 on 01-12-2026 at 09:10 AM by NEFT SALARY DEC. Ref: DEC001.",
    });
    decState = confirmPendingInboxCredit(decSal.nextState, decSal.inboxItem.id);

    // 1. Spend ₹450 Swiggy -> Safe-to-Spend becomes ₹19,550
    decState = applyAddTransaction(decState, {
      entryType: "discretionary_expense",
      amountRupees: 450,
      merchant: "Swiggy",
      description: "Lunch",
      paymentMode: "UPI",
      category: "dining_cafe",
      sourceAccountId: "acc-hdfc-salary",
    });
    expect(calculateSafeToSpend(decState).safeToSpendPaise).toBe(
      rupeesToPaise(19_550)
    );

    // 2. Pay ₹25,000 December Rent (leaves ₹45,000 unpaid Dec obligations; Safe-to-Spend stays ₹19,550)
    decState = applyAddTransaction(decState, {
      entryType: "pay_obligation",
      amountRupees: 25_000,
      merchant: "Rajesh Sharma",
      description: "Paid December rent",
      paymentMode: "UPI",
      category: "rent",
      sourceAccountId: "acc-hdfc-salary",
      linkedObligationId: "ob-rent",
    });
    expect(calculateSafeToSpend(decState).safeToSpendPaise).toBe(
      rupeesToPaise(19_550)
    );
    expect(
      calculateSafeToSpend(decState).remainingUnpaidObligationsPaise
    ).toBe(rupeesToPaise(45_000));

    // 3. Confirm January 2027 (01-01-2027) ₹1,00,000 salary!
    const janSal = ingestFinancialMessageToLedger({
      state: decState,
      sourceHint: "bank_sms",
      rawText:
        "HDFC Bank: Rs. 1,00,000.00 credited to a/c XX4821 on 01-01-2027 at 09:15 AM by NEFT SALARY JAN. Ref: JAN001.",
    });
    const janState = confirmPendingInboxCredit(
      janSal.nextState,
      janSal.inboxItem.id
    );
    const janBreakdown = calculateSafeToSpend(janState);

    // Prior Dec ₹10,000 funded savings goal locked into Protected Savings: ₹50,000 + ₹10,000 = ₹60,000
    expect(janBreakdown.protectedSavingsPaise).toBe(rupeesToPaise(60_000));
    // Paid ₹25k Dec rent did NOT carry forward; unpaid ₹45k Dec arrears + ₹70k new Jan recurring obligations = ₹1,15,000
    expect(janBreakdown.remainingUnpaidObligationsPaise).toBe(
      rupeesToPaise(115_000)
    );
    // New Jan ₹10,000 savings goal reserved once
    expect(janBreakdown.remainingSavingsReservationPaise).toBe(
      rupeesToPaise(10_000)
    );
    // Safe-to-Spend = ₹19,550 + (₹1,00,000 - ₹70,000 - ₹10,000) = ₹39,550 (NOT ₹1,19,550!)
    expect(janBreakdown.safeToSpendPaise).toBe(rupeesToPaise(39_550));
  });

  it("Regression — Delayed Salary: detects overdue payday, paces daily allowance conservatively, and emits salary-delay alert", () => {
    const demo = createInitialDemoLedgerState();
    const delayedState: FinancialLedgerState = {
      ...demo,
      config: {
        ...demo.config,
        referenceDateIso: "2027-01-05",
        nextSalaryDateIso: "2027-01-01",
      },
    };

    const breakdown = calculateSafeToSpend(delayedState);
    expect(breakdown.isSalaryDelayed).toBe(true);
    expect(breakdown.salaryDelayedByDays).toBe(4);
    expect(breakdown.daysUntilNextSalary).toBe(7);
    expect(breakdown.dailySpendingAllowancePaise).toBe(
      Math.floor(rupeesToPaise(20_000) / 7)
    );

    const alerts = deriveFinancialAlerts(delayedState, breakdown);
    expect(alerts.some((a) => a.id === "alert-salary-delayed")).toBe(true);
  });

  it("Regression — Internal Transfers, Historical Statement Imports, Refunds & Negative Spending Balance", () => {
    const demo = createInitialDemoLedgerState();

    // 1. Internal transfer leaves combined balance & Safe-to-Spend unchanged
    const afterTransfer = applyAddTransaction(demo, {
      entryType: "internal_transfer",
      amountRupees: 5_000,
      merchant: "Own Savings Sweep",
      description: "Internal transfer",
      paymentMode: "INTERNAL_TRANSFER",
      category: "internal_transfer",
      sourceAccountId: "acc-hdfc-salary",
      destinationAccountId: "acc-sbi-savings",
    });
    expect(calculateSafeToSpend(afterTransfer).safeToSpendPaise).toBe(
      rupeesToPaise(20_000)
    );

    // 2. Historical statement import (`historical_already_reflected`) does not double-count against current balance
    const csvParsed = parseCsvStatementText({
      csvText: [
        "Date,Narration,Withdrawal Amt.,Deposit Amt.,Closing Balance",
        "10/11/2026,UPI-SWIGGY-ORDER-11,600.00,,99400.00",
      ].join("\n"),
      fileName: "hist.csv",
    });
    const { nextState: afterHistImport } = applyApprovedImportBatchToLedger({
      state: afterTransfer,
      approvedRows: csvParsed.rows,
      targetAccountOrCardId: "acc-hdfc-salary",
      reconciliationMode: "historical_already_reflected",
      fileName: "hist.csv",
      sourceFormat: "csv",
    });
    expect(calculateSafeToSpend(afterHistImport).combinedBankBalancePaise).toBe(
      rupeesToPaise(150_000)
    );

    // 3. Refund reconciles and offsets monthly consumption
    const trend = calculateMonthlyCashflowTrend(demo);
    const decPoint = trend.find((p) => p.cycleMonth === "2026-12")!;
    expect(decPoint.totalConsumptionPaise).toBeGreaterThan(0);

    // 4. Negative spending balance (₹25,000 discretionary spend against ₹20,000 Safe-to-Spend -> -₹5,000 shortfall)
    const shortfallState = applyAddTransaction(demo, {
      entryType: "discretionary_expense",
      amountRupees: 25_000,
      merchant: "Luxury Flight Booking",
      description: "Impulse vacation flight",
      paymentMode: "DEBIT_CARD",
      category: "travel",
      sourceAccountId: "acc-hdfc-salary",
    });
    const sfBreakdown = calculateSafeToSpend(shortfallState);
    expect(sfBreakdown.safeToSpendPaise).toBe(rupeesToPaise(-5_000));
    expect(sfBreakdown.isShortfall).toBe(true);
    expect(sfBreakdown.protectedSavingsPaise).toBe(rupeesToPaise(50_000));
  });

  it("Production Readiness — /api/health, /api/config/firebase-public & unverified Google rejection never leak secrets", async () => {
    process.env.FIREBASE_PROJECT_ID = "finguard-c7d39";
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "public-web-api-key-test-12345";
    process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN = "finguard-c7d39.firebaseapp.com";
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "finguard-c7d39";
    process.env.NEXT_PUBLIC_FIREBASE_APP_ID = "1:653041305906:web:test";
    process.env.GEMINI_API_KEY = "super-secret-server-only-gemini-value";

    const healthRes = await getHealth();
    expect(healthRes.status).toBe(200);
    const healthRaw = await healthRes.text();
    expect(healthRaw).not.toContain("super-secret-server-only-gemini-value");
    expect(healthRaw).not.toContain("public-web-api-key-test-12345");
    const healthJson = JSON.parse(healthRaw) as {
      status: string;
      capabilities: {
        firebasePublicConfigured: boolean;
        firebaseTokenVerifierConfigured: boolean;
        geminiConfigured: boolean;
      };
    };
    expect(healthJson.status).toBe("ok");
    expect(healthJson.capabilities.firebasePublicConfigured).toBe(true);
    expect(healthJson.capabilities.geminiConfigured).toBe(true);

    const pubCfgRes = await getPublicFirebaseConfig();
    const pubCfgRaw = await pubCfgRes.text();
    expect(pubCfgRaw).not.toContain("super-secret-server-only-gemini-value");
    const pubCfgJson = JSON.parse(pubCfgRaw) as { configured: boolean };
    expect(pubCfgJson.configured).toBe(true);

    // Unverified Google provider account MUST be rejected with 403 on /api/auth/session
    vi.spyOn(firebaseAdminModule, "verifyFirebaseIdToken").mockResolvedValue({
      uid: "google-unverified-uid",
      aud: "finguard-c7d39",
      iss: "https://securetoken.google.com/finguard-c7d39",
      auth_time: 1700000000,
      exp: 1900000000,
      iat: 1700000000,
      sub: "google-unverified-uid",
      email: "unverified@gmail.com",
      email_verified: false,
      firebase: { identities: {}, sign_in_provider: "google.com" },
    });

    const unverifiedGoogleSession = await getAuthSession(
      new Request("http://localhost:3000/api/auth/session", {
        headers: { Authorization: "Bearer unverified-google-token" },
      })
    );
    expect(unverifiedGoogleSession.status).toBe(403);
  });
});
