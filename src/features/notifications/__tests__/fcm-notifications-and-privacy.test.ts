import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { rupeesToPaise } from "@/features/finance/currency";
import { createInitialDemoLedgerState } from "@/features/finance/data/synthetic-indian-data";
import {
  buildDefaultNotificationPreferences,
  buildTestNotificationItem,
  deriveNotificationsFromLedger,
  isLockScreenPrivacySafe,
  maskFcmTokenPreview,
  sanitizeLockScreenText,
} from "@/features/notifications/engine/notification-engine";

describe("Firebase Cloud Messaging (FCM) Privacy, Deduplication & 9-Category Engine", () => {
  it("scrubs sensitive balances, rupee amounts, OTPs, account endings, and UPI handles from lock-screen text", () => {
    const raw =
      "₹35,000 debited from A/c •••• 4821 to scammer@okicici (OTP 839201, Bal INR 1,15,000)";
    const scrubbed = sanitizeLockScreenText(raw);

    expect(scrubbed).not.toContain("35,000");
    expect(scrubbed).not.toContain("1,15,000");
    expect(scrubbed).not.toContain("4821");
    expect(scrubbed).not.toContain("839201");
    expect(scrubbed).not.toContain("scammer@okicici");
    expect(isLockScreenPrivacySafe(scrubbed)).toBe(true);
  });

  it("masks FCM device registration tokens before UI display", () => {
    const fakeToken = "fcmWebPushTokenExample_1234567890_abcdefghijklmnopqrstuvwxyz9x2z";
    const masked = maskFcmTokenPreview(fakeToken);
    expect(masked).toBe("fcmWe••••9x2z");
    expect(masked).not.toContain("1234567890");
  });

  it("generates privacy-safe alerts across all 9 financial & security scenarios and prevents duplicates", () => {
    const base = createInitialDemoLedgerState();
    const refDateIso = "2026-12-20";

    const richLedger = {
      ...base,
      config: {
        ...base.config,
        referenceDateIso: refDateIso,
        activeCycleMonth: "2026-12",
        // Force low Safe-to-Spend buffer (< 12% of ₹1,00,000 salary)
        protectedSavingsPaise: rupeesToPaise(68_000),
      },
      creditCards: [
        {
          ...base.creditCards[0]!,
          statementDuePaise: rupeesToPaise(5_000),
          dueDateIso: "2026-12-24", // 4 days away
        },
      ],
      loans: [
        {
          ...base.loans[0]!,
          monthlyEmiPaise: rupeesToPaise(15_000),
          nextDueDateIso: "2026-12-23", // 3 days away
        },
      ],
      obligations: [
        ...base.obligations,
        {
          id: "ob-upcoming-elec",
          title: "BESCOM Electricity Bill",
          category: "electricity" as const,
          allocatedPaise: rupeesToPaise(4_000),
          paidPaise: 0,
          dueDateIso: "2026-12-22", // 2 days away -> triggers upcoming_recurring_bill AND lowers Safe-to-Spend to ₹0/shortfall!
          isRecurringMonthly: true,
          payeeLabel: "BESCOM",
        },
      ],
      goals: [
        {
          id: "goal-emergency-1",
          title: "Emergency Reserve",
          category: "emergency_fund" as const,
          targetAmountPaise: rupeesToPaise(100_000),
          existingSavedPaise: rupeesToPaise(55_000), // 55% -> 50% milestone
          monthlyContributionPaise: rupeesToPaise(10_000),
          targetDateIso: "2027-06-01",
          createdAtIso: "2026-12-01T00:00:00.000Z",
          updatedAtIso: "2026-12-20T00:00:00.000Z",
        },
      ],
      transactions: [
        ...base.transactions,
        {
          id: "txn-midnight-35k",
          timestampIso: "2026-12-20T02:14:00+05:30",
          transactionDateIso: "2026-12-20",
          transactionTime: "02:14",
          hasExplicitTime: true,
          cycleMonth: "2026-12",
          merchant: "Unknown Late Night Electronics",
          description: "2 AM high-risk purchase",
          amountPaise: rupeesToPaise(35_000),
          kind: "expense" as const,
          paymentMode: "UPI" as const,
          category: "shopping_ecommerce" as const,
          classification: "discretionary_want" as const,
          riskScore: 82,
          riskTier: "high" as const,
          riskStatus: "flagged_review" as const,
        },
      ],
      inboxItems: [
        {
          id: "inbox-phishing-kyc",
          createdAtIso: "2026-12-20T10:00:00.000Z",
          sourceKind: "suspicious_message" as const,
          classification: "suspicious_message" as const,
          hasExplicitTime: true,
          merchantOrCounterparty: "Fake SBI KYC Portal",
          verificationStatus: "conflicting_evidence" as const,
          resolutionStatus: "security_quarantined" as const,
          reconciliationExplanation:
            "Suspicious KYC APK link quarantined before execution.",
          riskTier: "high" as const,
          riskScore: 92,
          riskIndicators: ["Malicious APK link", "Artificial urgency"],
          sanitizedSummary: "Fake KYC suspension notice quarantined.",
        },
      ],
    };

    const firstPass = deriveNotificationsFromLedger({
      ledger: richLedger,
      existingNotifications: [],
      preferences: buildDefaultNotificationPreferences(),
      workspaceMode: "personal",
    });

    const categories = new Set(
      firstPass.newlyGenerated.map((n) => n.category)
    );

    expect(categories.has("suspicious_transaction")).toBe(true);
    expect(categories.has("midnight_activity")).toBe(true);
    expect(categories.has("large_unusual_payment")).toBe(true);
    expect(categories.has("fraud_phishing_alert")).toBe(true);
    expect(categories.has("low_safe_to_spend")).toBe(true);
    expect(categories.has("salary_credited")).toBe(true);
    expect(categories.has("emi_card_due")).toBe(true);
    expect(categories.has("savings_goal_progress")).toBe(true);
    expect(categories.has("upcoming_recurring_bill")).toBe(true);

    // Every single lock-screen title and body MUST be privacy-safe (zero rupee amounts or account digits)
    for (const notif of firstPass.newlyGenerated) {
      expect(isLockScreenPrivacySafe(notif.lockScreenTitle)).toBe(true);
      expect(isLockScreenPrivacySafe(notif.lockScreenBody)).toBe(true);
    }

    // Second pass with existingNotifications MUST produce zero duplicates
    const secondPass = deriveNotificationsFromLedger({
      ledger: richLedger,
      existingNotifications: firstPass.mergedNotifications,
      preferences: buildDefaultNotificationPreferences(),
      workspaceMode: "personal",
    });
    expect(secondPass.newlyGenerated).toHaveLength(0);
    expect(secondPass.mergedNotifications).toHaveLength(
      firstPass.mergedNotifications.length
    );
  });

  it("respects granular category opt-out preferences and never alerts unverified salary claims", () => {
    const base = createInitialDemoLedgerState();
    const ledgerWithUnverifiedSalary = {
      ...base,
      transactions: [
        {
          id: "txn-unverified-salary",
          timestampIso: "2026-12-20T11:00:00+05:30",
          cycleMonth: "2026-12",
          merchant: "Fake Payroll Email",
          description: "Unverified salary claim",
          amountPaise: rupeesToPaise(100_000),
          kind: "income" as const,
          paymentMode: "NEFT" as const,
          category: "salary" as const,
          detailedCategory: "salary" as const,
          classification: "income_inflow" as const,
          verificationStatus: "pending_verification" as const,
        },
      ],
    };

    const res = deriveNotificationsFromLedger({
      ledger: ledgerWithUnverifiedSalary,
      existingNotifications: [],
      preferences: {
        ...buildDefaultNotificationPreferences(),
        savingsGoalProgress: false,
      },
      workspaceMode: "personal",
    });

    expect(
      res.newlyGenerated.some((n) => n.category === "salary_credited")
    ).toBe(false);
    expect(
      res.newlyGenerated.some((n) => n.category === "savings_goal_progress")
    ).toBe(false);

    const testItem = buildTestNotificationItem({
      workspaceMode: "personal",
      deliveryChannel: "fcm_http_v1",
      fcmMessageId: "projects/finguard-c7d39/messages/123",
    });
    expect(isLockScreenPrivacySafe(testItem.lockScreenTitle)).toBe(true);
    expect(isLockScreenPrivacySafe(testItem.lockScreenBody)).toBe(true);
  });

  it("enforces owner-only verified-email Firestore rules on fcmDevices and notifications", () => {
    const rulesText = fs.readFileSync(
      path.join(process.cwd(), "firestore.rules"),
      "utf8"
    );
    expect(rulesText).toContain("match /fcmDevices/{deviceId}");
    expect(rulesText).toContain("match /notifications/{notificationId}");
    expect(rulesText).toContain("request.auth.token.email_verified == true");

    const swText = fs.readFileSync(
      path.join(process.cwd(), "public", "firebase-messaging-sw.js"),
      "utf8"
    );
    expect(swText).toContain("scrubForLockScreen");
    expect(swText).not.toContain("AIza");
  });
});
