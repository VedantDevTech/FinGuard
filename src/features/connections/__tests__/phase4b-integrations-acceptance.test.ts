import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as postAaRoute } from "@/app/api/connections/aa/route";
import { POST as postCompanionIngest } from "@/app/api/connections/companion-ingest/route";
import { POST as postGmailRoute } from "@/app/api/connections/gmail/route";
import { GET as getGmailCallbackRoute } from "@/app/api/connections/gmail/callback/route";
import { createDefaultFinancialConnections } from "@/features/connections/direct-bank/bank-connector";
import { rupeesToPaise } from "@/features/finance/currency";
import { createInitialDemoLedgerState } from "@/features/finance/data/synthetic-indian-data";
import { applyAddTransaction } from "@/features/finance/engine/ledger-mutations";
import {
  calculateMonthlyCashflowTrend,
  calculateSafeToSpend,
} from "@/features/finance/engine/safe-to-spend";
import type { FinancialLedgerState } from "@/features/finance/types";
import {
  ingestAccountAggregatorPayloadToLedger,
  ingestFinancialMessageToLedger,
  updateConnectionStatusInLedger,
} from "@/features/inbox/engine/multi-source-reconciler";
import { assertOwnerUid } from "@/features/persistence/firestore-ledger-service";
import * as firebaseAdminModule from "@/lib/firebase/admin";
import {
  createSignedOAuthState,
  decryptOAuthTokenPayload,
  encryptOAuthTokenPayload,
  verifySignedOAuthState,
} from "@/lib/security/token-encryption";

function createCleanPhase4BLedger(): FinancialLedgerState {
  const demo = createInitialDemoLedgerState();
  return {
    ...demo,
    transactions: [],
    inboxItems: [],
    transactionEvidence: [],
    securityAlerts: [],
    merchantRules: [],
    connections: createDefaultFinancialConnections(),
  };
}

describe("Phase 4B — Multi-Source Automatic Financial Integrations & 8 Mandatory Acceptance Scenarios", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
  });

  it("Scenario 1: One ₹450 Swiggy purchase received from FIVE distinct sources creates EXACTLY ONE canonical transaction (and never merges on amount+time alone)", () => {
    let state = createCleanPhase4BLedger();
    const safeBefore = calculateSafeToSpend(state).safeToSpendPaise;
    expect(safeBefore).toBe(rupeesToPaise(20_000));

    // Source 1: UPI Payment App Notification (PhonePe)
    state = ingestFinancialMessageToLedger({
      state,
      sourceHint: "upi_notification",
      rawText:
        "PhonePe: Paid ₹450.00 to Swiggy on 20/12/2026 at 1:30 PM via HDFC Bank XX4821. UPI Ref: 635413309911.",
    }).nextState;

    // Source 2: Bank SMS (HDFC Bank)
    state = ingestFinancialMessageToLedger({
      state,
      sourceHint: "bank_sms",
      rawText:
        "Rs.450.00 debited from a/c **4821 on 20-12-2026 at 13:30:05 to VPA swiggy@icici (UPI Ref No 635413309911).",
    }).nextState;

    // Source 3: Gmail Bank Confirmation Email
    state = ingestFinancialMessageToLedger({
      state,
      sourceHint: "transaction_email",
      rawText:
        "From: alerts@hdfcbank.net\nSubject: Debit Alert\nINR 450.00 debited from HDFC A/c XX4821 towards SWIGGY on 20 Dec 2026 13:30:12. UPI Ref: 635413309911.",
    }).nextState;

    // Source 4: Merchant Order Receipt (no UTR, matched via distinct channel + merchant + amount + timestamp proximity)
    state = ingestFinancialMessageToLedger({
      state,
      sourceHint: "receipt_image",
      rawText:
        "Swiggy Order Receipt: Paid ₹450.00 towards Swiggy on 20-12-2026 at 13:31:00 from A/c 4821.",
    }).nextState;

    // Source 5: Setu Account Aggregator FI Feed
    state = ingestAccountAggregatorPayloadToLedger({
      state,
      accounts: [
        {
          fipId: "HDFC-FIP",
          institutionName: "HDFC Bank",
          maskedAccountNumber: "•••• 4821",
          accountType: "SAVINGS",
          currentBalancePaise: rupeesToPaise(99_550),
          balanceAsOfIso: "2026-12-20T14:00:00+05:30",
          transactions: [
            {
              txnId: "AA-SWIGGY-1",
              utrOrRef: "635413309911",
              fipId: "HDFC-FIP",
              institutionName: "HDFC Bank",
              maskedAccountNumber: "4821",
              transactionDateIso: "2026-12-20",
              transactionTime: "13:30:05",
              hasExplicitTime: true,
              amountPaise: rupeesToPaise(450),
              direction: "debit",
              mode: "UPI",
              narration: "UPI/DR/635413309911/SWIGGY",
            },
          ],
        },
      ],
    }).nextState;

    // Must produce EXACTLY ONE canonical transaction with 5 supporting evidence records!
    expect(state.transactions).toHaveLength(1);
    expect(state.transactions[0]?.supportingEvidenceCount).toBe(5);
    expect(state.transactions[0]?.verificationStatus).toBe("corroborated");
    expect(calculateSafeToSpend(state).safeToSpendPaise).toBe(
      rupeesToPaise(19_550)
    );

    // Anti-false-merge check: another ₹450 payment at 13:30:20 to a DIFFERENT merchant (Uber) without matching UTR MUST NOT merge!
    const afterUber = ingestFinancialMessageToLedger({
      state,
      sourceHint: "bank_sms",
      rawText:
        "Rs.450.00 debited from a/c **4821 on 20-12-2026 at 13:30:20 to UBER INDIA SYSTEMS.",
    }).nextState;
    expect(afterUber.transactions).toHaveLength(2);
  });

  it("Scenario 2: Two genuine ₹20 tea purchases remain separate transactions", () => {
    let state = createCleanPhase4BLedger();
    state = ingestFinancialMessageToLedger({
      state,
      sourceHint: "bank_sms",
      rawText:
        "Rs.20.00 debited from a/c **4821 on 20-12-2026 at 09:30 AM to RAMESH ENTERPRISES (UPI Ref No 635409300001).",
    }).nextState;
    state = ingestFinancialMessageToLedger({
      state,
      sourceHint: "bank_sms",
      rawText:
        "Rs.20.00 debited from a/c **4821 on 20-12-2026 at 05:15 PM to RAMESH ENTERPRISES (UPI Ref No 635417150002).",
    }).nextState;

    expect(state.transactions).toHaveLength(2);
    expect(calculateSafeToSpend(state).safeToSpendPaise).toBe(
      rupeesToPaise(19_960)
    );
  });

  it("Scenario 3: A fake ₹1,00,000 salary email does NOT increase verified available balance", () => {
    const base = createCleanPhase4BLedger();
    const before = calculateSafeToSpend(base);

    // 3A: Spoofed salary email with phishing link -> quarantined immediately
    const spoofed = ingestFinancialMessageToLedger({
      state: base,
      sourceHint: "transaction_email",
      rawText:
        "From: payroll@hr-salary-claim.xyz\nSubject: Salary Credited Rs. 1,00,000\nYour salary of ₹1,00,000 is ready. Click link http://salary-claim-demo.xyz to claim your salary.",
    });
    expect(spoofed.inboxItem.resolutionStatus).toBe("security_quarantined");
    expect(calculateSafeToSpend(spoofed.nextState).combinedBankBalancePaise).toBe(
      before.combinedBankBalancePaise
    );
    expect(calculateSafeToSpend(spoofed.nextState).safeToSpendPaise).toBe(
      before.safeToSpendPaise
    );

    // 3B: Plain unverified salary email without link -> held in pending_verification, verified balance STILL unchanged
    const unverifiedSalaryEmail = ingestFinancialMessageToLedger({
      state: base,
      sourceHint: "transaction_email",
      rawText:
        "From: alerts@bank-demo.example\nSubject: Credit Alert\nINR 1,00,000.00 credited to A/c XX4821 on 20-12-2026 towards MONTHLY SALARY.",
    });
    expect(unverifiedSalaryEmail.inboxItem.verificationStatus).toBe(
      "pending_verification"
    );
    expect(
      calculateSafeToSpend(unverifiedSalaryEmail.nextState).safeToSpendPaise
    ).toBe(before.safeToSpendPaise);
  });

  it("Scenario 4: A suspicious ₹35,000 transaction at 2:00 AM generates an explainable Sleep Guard high-risk alert", () => {
    const base = createCleanPhase4BLedger();
    const res = ingestFinancialMessageToLedger({
      state: base,
      sourceHint: "bank_sms",
      rawText:
        "HDFC Bank: Rs.35,000.00 sent from a/c XX4821 to UNKNOWN NIGHT MERCHANT on 20-12-2026 at 02:00 AM via IMPS Ref: 635402001122.",
    });

    expect(res.inboxItem.riskTier).toBe("high");
    expect(res.inboxItem.riskScore).toBeGreaterThanOrEqual(70);
    expect(
      res.inboxItem.riskIndicators.some((f) => f.includes("Sleep Guard"))
    ).toBe(true);
    expect(res.createdAlert?.severity).toBe("high");
  });

  it("Scenario 5: A transaction without SMS is reconciled cleanly through Gmail + Account Aggregator", () => {
    let state = createCleanPhase4BLedger();

    // Arrives via Gmail e-commerce/transit alert (no SMS!)
    state = ingestFinancialMessageToLedger({
      state,
      sourceHint: "transaction_email",
      rawText:
        "From: noreply@bmrcl.co.in\nSubject: Payment Confirmation\nPaid ₹180.00 to NAMMA METRO BMRCL on 19-12-2026 at 09:12:00 via HDFC A/c 4821. UPI Ref: 635309120044.",
    }).nextState;

    // Later corroborated via Setu Account Aggregator FI feed (still zero SMS!)
    const aaRes = ingestAccountAggregatorPayloadToLedger({
      state,
      accounts: [
        {
          fipId: "HDFC-FIP",
          institutionName: "HDFC Bank",
          maskedAccountNumber: "•••• 4821",
          accountType: "SAVINGS",
          currentBalancePaise: rupeesToPaise(99_820),
          balanceAsOfIso: "2026-12-20T10:00:00+05:30",
          transactions: [
            {
              txnId: "AA-METRO-180",
              utrOrRef: "635309120044",
              fipId: "HDFC-FIP",
              institutionName: "HDFC Bank",
              maskedAccountNumber: "4821",
              transactionDateIso: "2026-12-19",
              transactionTime: "09:12:00",
              hasExplicitTime: true,
              amountPaise: rupeesToPaise(180),
              direction: "debit",
              mode: "UPI",
              narration: "UPI/DR/635309120044/NAMMA METRO BMRCL",
            },
          ],
        },
      ],
    });

    expect(aaRes.corroboratedCount).toBe(1);
    expect(aaRes.nextState.transactions).toHaveLength(1);
    expect(aaRes.nextState.transactions[0]?.supportingEvidenceCount).toBe(2);
    expect(calculateSafeToSpend(aaRes.nextState).safeToSpendPaise).toBe(
      rupeesToPaise(19_820)
    );
  });

  it("Scenario 6: A credit card purchase followed by credit card repayment does NOT duplicate expenses", () => {
    let state = createCleanPhase4BLedger();

    // 1. Spend ₹3,000 on Credit Card
    state = applyAddTransaction(state, {
      entryType: "discretionary_expense",
      amountRupees: 3_000,
      merchant: "Amazon Electronics",
      description: "SSD drive",
      paymentMode: "CREDIT_CARD",
      category: "shopping_ecommerce",
      creditCardId: "cc-hdfc-millennia",
      timestampIso: "2026-12-18T15:00:00+05:30",
    });

    // Safe-to-Spend dropped by ₹3,000 (₹20,000 -> ₹17,000) via uncovered credit commitment
    expect(calculateSafeToSpend(state).safeToSpendPaise).toBe(
      rupeesToPaise(17_000)
    );

    // 2. Repay ₹3,000 unbilled + ₹5,000 statement due (₹8,000 total) via bank SMS credit card bill payment
    state = ingestFinancialMessageToLedger({
      state,
      sourceHint: "bank_sms",
      rawText:
        "HDFC Bank: Rs.8,000.00 debited from a/c **4821 on 20-12-2026 towards HDFC CREDIT CARD BILL PAYMENT.",
    }).nextState;

    // Monthly consumption expenditure MUST equal ONLY the ₹3,000 purchase, NOT ₹11,000!
    const trend = calculateMonthlyCashflowTrend(state);
    const decPoint = trend.find((p) => p.cycleMonth === "2026-12")!;
    expect(decPoint.totalConsumptionPaise).toBe(rupeesToPaise(3_000));
  });

  it("Scenario 7: Disconnecting a source stops future synchronization across both Account Aggregator and Ledger", async () => {
    // 7A: Ledger-level disconnect guard
    let state = createCleanPhase4BLedger();
    state = updateConnectionStatusInLedger(
      state,
      "conn-account-aggregator",
      { mode: "disconnected", aaConsentStatus: "REVOKED" }
    );

    expect(() =>
      ingestAccountAggregatorPayloadToLedger({
        state,
        accounts: [],
      })
    ).toThrow("disconnected");

    // 7B: Server AA route create -> approve -> revoke -> sync returns HTTP 409
    const createRes = await postAaRoute(
      new Request("http://localhost:3000/api/connections/aa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "demo", action: "create_consent" }),
      })
    );
    const created = (await createRes.json()) as {
      consent: { consentId: string };
    };

    await postAaRoute(
      new Request("http://localhost:3000/api/connections/aa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "demo",
          action: "approve_sandbox_consent",
          consentId: created.consent.consentId,
        }),
      })
    );

    await postAaRoute(
      new Request("http://localhost:3000/api/connections/aa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "demo",
          action: "revoke_consent",
          consentId: created.consent.consentId,
        }),
      })
    );

    const blockedSyncRes = await postAaRoute(
      new Request("http://localhost:3000/api/connections/aa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "demo",
          action: "sync_fi_data",
          consentId: created.consent.consentId,
        }),
      })
    );
    expect(blockedSyncRes.status).toBe(409);
  });

  it("Scenario 8 & Token Vault Security: Enforces strict cross-user isolation, AES-256-GCM encryption, and honest Gmail credential blocker reporting", async () => {
    expect(() => assertOwnerUid("uid-user-a", "uid-user-b")).toThrow(
      "Unauthorized user scope access denied."
    );

    const rules = fs.readFileSync(
      path.join(process.cwd(), "firestore.rules"),
      "utf8"
    );
    expect(rules).toContain("match /connections/{connectionId}");
    expect(rules).toContain("request.auth.token.email_verified == true");

    // Unauthenticated personal connection endpoints return 401
    const unauthGmail = await postGmailRoute(
      new Request("http://localhost:3000/api/connections/gmail", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync" }),
      })
    );
    expect(unauthGmail.status).toBe(401);

    const unauthCompanion = await postCompanionIngest(
      new Request("http://localhost:3000/api/connections/companion-ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: "android_sms",
          appPackageOrSender: "AD-HDFCBK",
          sanitizedAlertText: "Rs.200 debited from a/c 4821",
        }),
      })
    );
    expect(unauthCompanion.status).toBe(401);

    // Authenticated user calling Gmail sync without server OAuth env vars receives transparent 503 blocker (never fabricated sync!)
    process.env.FIREBASE_PROJECT_ID = "finguard-c7d39";
    delete process.env.GMAIL_OAUTH_CLIENT_ID;
    delete process.env.GMAIL_OAUTH_CLIENT_SECRET;
    vi.spyOn(firebaseAdminModule, "verifyFirebaseIdToken").mockResolvedValue({
      uid: "uid-verified-1",
      aud: "finguard-c7d39",
      iss: "https://securetoken.google.com/finguard-c7d39",
      auth_time: 1,
      exp: 2,
      iat: 1,
      sub: "uid-verified-1",
      email_verified: true,
      firebase: { identities: {}, sign_in_provider: "google.com" },
    });

    const honestBlockerRes = await postGmailRoute(
      new Request("http://localhost:3000/api/connections/gmail", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({ action: "sync" }),
      })
    );
    expect(honestBlockerRes.status).toBe(503);
    const blockerJson = (await honestBlockerRes.json()) as { mode: string };
    expect(blockerJson.mode).toBe("missing_credentials");

    // AES-256-GCM encryption & HMAC OAuth state verification
    const testKey = "test-aes-256-gcm-encryption-secret-key-99";
    const env = encryptOAuthTokenPayload(
      JSON.stringify({ refreshToken: "1//sample-token" }),
      testKey
    );
    expect(env.ciphertextBase64).not.toContain("sample-token");
    expect(decryptOAuthTokenPayload(env, testKey)).toContain("sample-token");

    const signedState = createSignedOAuthState("uid-verified-1", testKey);
    expect(verifySignedOAuthState(signedState, testKey)).toEqual({
      valid: true,
      uid: "uid-verified-1",
    });
    expect(verifySignedOAuthState(`${signedState}tampered`, testKey).valid).toBe(
      false
    );
  });

  it("Scenario 9: Connect Gmail initiates valid Google OAuth 2.0 consent flow, callback resolves public Cloud Run origin, and serverOAuthVault denies client access", async () => {
    process.env.FIREBASE_PROJECT_ID = "finguard-c7d39";
    process.env.GMAIL_OAUTH_CLIENT_ID = "mock-client-id-for-unit-test.apps.googleusercontent.com";
    process.env.GMAIL_OAUTH_CLIENT_SECRET = "mock-client-secret-for-unit-test";
    process.env.OAUTH_TOKEN_ENCRYPTION_KEY = "mock-32-char-encryption-key-unit-test-01";
    process.env.GMAIL_OAUTH_REDIRECT_URI =
      "https://finguard-ai-7697654769.asia-south1.run.app/api/connections/gmail/callback";

    vi.spyOn(firebaseAdminModule, "verifyFirebaseIdToken").mockResolvedValue({
      uid: "uid-verified-gmail-user",
      aud: "finguard-c7d39",
      iss: "https://securetoken.google.com/finguard-c7d39",
      auth_time: 1,
      exp: 2,
      iat: 1,
      sub: "uid-verified-gmail-user",
      email_verified: true,
      firebase: { identities: {}, sign_in_provider: "google.com" },
    });

    const connectRes = await postGmailRoute(
      new Request("http://0.0.0.0:8080/api/connections/gmail", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-token",
        },
        body: JSON.stringify({ action: "auth_url" }),
      })
    );
    expect(connectRes.status).toBe(200);
    const connectJson = (await connectRes.json()) as {
      mode: string;
      authUrl: string;
    };
    expect(connectJson.mode).toBe("ready");

    const parsedAuthUrl = new URL(connectJson.authUrl);
    expect(parsedAuthUrl.origin + parsedAuthUrl.pathname).toBe(
      "https://accounts.google.com/o/oauth2/v2/auth"
    );
    expect(parsedAuthUrl.searchParams.get("scope")).toBe(
      "https://www.googleapis.com/auth/gmail.readonly"
    );
    expect(parsedAuthUrl.searchParams.get("redirect_uri")).toBe(
      "https://finguard-ai-7697654769.asia-south1.run.app/api/connections/gmail/callback"
    );
    expect(parsedAuthUrl.searchParams.get("access_type")).toBe("offline");
    expect(parsedAuthUrl.searchParams.get("prompt")).toBe("consent");
    expect(parsedAuthUrl.searchParams.get("include_granted_scopes")).toBe("false");

    const stateParam = parsedAuthUrl.searchParams.get("state") ?? "";
    expect(
      verifySignedOAuthState(stateParam, process.env.OAUTH_TOKEN_ENCRYPTION_KEY)
    ).toEqual({
      valid: true,
      uid: "uid-verified-gmail-user",
    });

    // Callback inside Cloud Run container (0.0.0.0:8080) redirects cleanly to public Cloud Run URL
    const cbRes = await getGmailCallbackRoute(
      new Request("http://0.0.0.0:8080/api/connections/gmail/callback")
    );
    expect([302, 307]).toContain(cbRes.status);
    expect(cbRes.headers.get("location")).toBe(
      "https://finguard-ai-7697654769.asia-south1.run.app/connections?gmail_error=missing_code_or_state"
    );

    // Verify firestore.rules explicitly blocks all direct client access to serverOAuthVault
    const rules = fs.readFileSync(
      path.join(process.cwd(), "firestore.rules"),
      "utf8"
    );
    expect(rules).toContain("match /serverOAuthVault/{document=**}");
    expect(rules).toContain("allow read, write: if false;");
  });
});
