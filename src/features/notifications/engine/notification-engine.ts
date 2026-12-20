import { formatINR } from "@/features/finance/currency";
import { calculateSafeToSpend } from "@/features/finance/engine/safe-to-spend";
import type {
  FinancialLedgerState,
  NotificationPreferences,
} from "@/features/finance/types";
import type {
  FinGuardNotificationItem,
  NotificationCategory,
  NotificationDeliveryChannel,
} from "@/features/notifications/types";

const DEFAULT_SAFE_TITLE = "FinGuard AI · Financial Alert";
const DEFAULT_SAFE_BODY =
  "You have a new financial update ready for review in FinGuard AI.";

/**
 * Deterministically strips sensitive financial amounts, account/card digits,
 * OTPs, and UPI handles so OS lock-screen notifications never leak private balances.
 */
export function sanitizeLockScreenText(
  rawText: string,
  fallback = DEFAULT_SAFE_BODY
): string {
  const trimmed = rawText.trim();
  if (!trimmed) return fallback;

  const cleaned = trimmed
    // Strip ₹ / INR / Rs. currency expressions
    .replace(/(?:₹|INR|Rs\.?)\s*[\d,]+(?:\.\d{1,2})?/gi, "[amount hidden]")
    // Strip Indian/Western comma-grouped figures (e.g., 1,00,000 or 35,000)
    .replace(/\b\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?\b/g, "[amount hidden]")
    // Strip 4+ consecutive digits (OTPs, card/account last-4, PINs, large figures)
    .replace(/\b\d{4,}\b/g, "••••")
    // Strip masked card/account endings (•••• 4821)
    .replace(/[•*]{2,}\s*\d{2,4}/g, "••••")
    // Strip UPI handles and emails
    .replace(/[A-Za-z0-9._-]+@[A-Za-z0-9.-]+/g, "[handle hidden]")
    .replace(/\s{2,}/g, " ")
    .trim();

  return cleaned || fallback;
}

/**
 * Verifies that a lock-screen preview string contains zero currency amounts,
 * 4+ digit sequences, or UPI/email handles.
 */
export function isLockScreenPrivacySafe(text: string): boolean {
  if (!text || !text.trim()) return false;
  if (/(?:₹|\bINR\b|\bRs\.?\s*\d)/i.test(text)) return false;
  if (/\b\d{1,3}(?:,\d{2,3})+\b/.test(text)) return false;
  if (/\b\d{4,}\b/.test(text)) return false;
  if (/[A-Za-z0-9._-]+@[A-Za-z0-9.-]+/.test(text)) return false;
  return true;
}

export function maskFcmTokenPreview(rawToken: string): string {
  const clean = rawToken.trim();
  if (clean.length <= 12) return "fcm••••";
  return `${clean.slice(0, 5)}••••${clean.slice(-4)}`;
}

export function buildDefaultNotificationPreferences(
  existing?: Partial<NotificationPreferences>
): NotificationPreferences {
  return {
    billReminders: existing?.billReminders ?? true,
    shortfallAlerts: existing?.shortfallAlerts ?? true,
    unusualSpendAlerts: existing?.unusualSpendAlerts ?? true,
    weeklyDigest: existing?.weeklyDigest ?? true,
    pushEnabled: existing?.pushEnabled ?? false,
    privacyLockScreenMasking: existing?.privacyLockScreenMasking ?? true,
    suspiciousTransactions: existing?.suspiciousTransactions ?? true,
    midnightActivity: existing?.midnightActivity ?? true,
    largeUnusualPayments: existing?.largeUnusualPayments ?? true,
    fraudAndPhishing: existing?.fraudAndPhishing ?? true,
    lowSafeToSpend: existing?.lowSafeToSpend ?? true,
    salaryCredits: existing?.salaryCredits ?? true,
    emiAndCardDues: existing?.emiAndCardDues ?? true,
    savingsGoalProgress: existing?.savingsGoalProgress ?? true,
    upcomingRecurringBills: existing?.upcomingRecurringBills ?? true,
  };
}

export function isCategoryEnabledInPreferences(
  category: NotificationCategory,
  prefs?: NotificationPreferences
): boolean {
  if (category === "system_test") return true;
  const normalized = buildDefaultNotificationPreferences(prefs);

  switch (category) {
    case "suspicious_transaction":
      return (
        normalized.unusualSpendAlerts !== false &&
        normalized.suspiciousTransactions !== false
      );
    case "midnight_activity":
      return (
        normalized.unusualSpendAlerts !== false &&
        normalized.midnightActivity !== false
      );
    case "large_unusual_payment":
      return (
        normalized.unusualSpendAlerts !== false &&
        normalized.largeUnusualPayments !== false
      );
    case "fraud_phishing_alert":
      return (
        normalized.unusualSpendAlerts !== false &&
        normalized.fraudAndPhishing !== false
      );
    case "low_safe_to_spend":
      return (
        normalized.shortfallAlerts !== false &&
        normalized.lowSafeToSpend !== false
      );
    case "salary_credited":
      return normalized.salaryCredits !== false;
    case "emi_card_due":
      return (
        normalized.billReminders !== false &&
        normalized.emiAndCardDues !== false
      );
    case "savings_goal_progress":
      return normalized.savingsGoalProgress !== false;
    case "upcoming_recurring_bill":
      return (
        normalized.billReminders !== false &&
        normalized.upcomingRecurringBills !== false
      );
  }
}

function isHourInsideWindow(
  hour: number,
  startHour: number,
  endHour: number
): boolean {
  if (startHour === endHour) return false;
  if (startHour > endHour) {
    // Overnight window e.g. 23 -> 6
    return hour >= startHour || hour < endHour;
  }
  return hour >= startHour && hour < endHour;
}

function daysBetweenIsoDates(fromDateIso: string, toDateIso: string): number {
  const from = new Date(`${fromDateIso.slice(0, 10)}T00:00:00Z`).getTime();
  const to = new Date(`${toDateIso.slice(0, 10)}T00:00:00Z`).getTime();
  if (Number.isNaN(from) || Number.isNaN(to)) return 999;
  return Math.round((to - from) / (24 * 60 * 60 * 1000));
}

function routePrefix(mode: "personal" | "demo"): string {
  return mode === "demo" ? "/demo" : "";
}

/**
 * Evaluates all 9 financial & security scenarios deterministically from ledger state,
 * generating privacy-safe lock-screen previews and strictly deduplicating via `dedupeKey`.
 */
export function deriveNotificationsFromLedger(params: {
  ledger: FinancialLedgerState;
  existingNotifications?: FinGuardNotificationItem[];
  preferences?: NotificationPreferences;
  workspaceMode?: "personal" | "demo";
  deliveryChannel?: NotificationDeliveryChannel;
}): {
  mergedNotifications: FinGuardNotificationItem[];
  newlyGenerated: FinGuardNotificationItem[];
} {
  const {
    ledger,
    existingNotifications = [],
    preferences,
    workspaceMode = "personal",
    deliveryChannel = "in_app_only",
  } = params;

  const seenDedupeKeys = new Set(existingNotifications.map((n) => n.dedupeKey));
  const newlyGenerated: FinGuardNotificationItem[] = [];
  const nowIso = new Date().toISOString();
  const refDateIso =
    ledger.config.referenceDateIso?.slice(0, 10) || nowIso.slice(0, 10);
  const prefix = routePrefix(workspaceMode);

  const pushCandidate = (
    item: Omit<
      FinGuardNotificationItem,
      "id" | "lockScreenTitle" | "lockScreenBody" | "deliveryChannel" | "readAtIso"
    > & {
      lockScreenTitle: string;
      lockScreenBody: string;
    }
  ) => {
    if (seenDedupeKeys.has(item.dedupeKey)) return;
    if (!isCategoryEnabledInPreferences(item.category, preferences)) return;

    seenDedupeKeys.add(item.dedupeKey);
    const safeTitle = sanitizeLockScreenText(
      item.lockScreenTitle,
      DEFAULT_SAFE_TITLE
    );
    const safeBody = sanitizeLockScreenText(
      item.lockScreenBody,
      DEFAULT_SAFE_BODY
    );

    newlyGenerated.push({
      ...item,
      id: `notif-${item.dedupeKey.replace(/[^a-zA-Z0-9_-]/g, "-")}`,
      lockScreenTitle: safeTitle,
      lockScreenBody: safeBody,
      deliveryChannel,
      readAtIso: null,
    });
  };

  const secPrefs = ledger.securityPreferences;
  const sleepStart =
    secPrefs?.sleepWindowStartHour ?? secPrefs?.nightWindowStartHour ?? 23;
  const sleepEnd =
    secPrefs?.sleepWindowEndHour ?? secPrefs?.nightWindowEndHour ?? 6;
  const sleepThreshold =
    secPrefs?.sleepGuardAlertThresholdPaise ??
    secPrefs?.nightTransactionThresholdPaise ??
    150_000;
  const largeThreshold = secPrefs?.largeTransactionThresholdPaise ?? 2_000_000;

  // 1, 2, 3 & 6: Inspect transactions for Midnight Activity, Suspicious Risk, Large Payments, and Salary Credits
  for (const txn of ledger.transactions) {
    if (
      txn.transactionStatus === "failed" ||
      txn.transactionStatus === "reversed"
    ) {
      continue;
    }

    const dismissedOrSafe =
      txn.riskStatus === "confirmed_safe" || txn.riskStatus === "dismissed";

    // (2) Midnight / Sleep Guard Activity
    if (
      txn.kind === "expense" &&
      !dismissedOrSafe &&
      txn.hasExplicitTime &&
      txn.transactionTime &&
      txn.amountPaise >= sleepThreshold &&
      secPrefs?.sleepGuardEnabled !== false
    ) {
      const hour = Number.parseInt(txn.transactionTime.split(":")[0] ?? "", 10);
      if (!Number.isNaN(hour) && isHourInsideWindow(hour, sleepStart, sleepEnd)) {
        pushCandidate({
          dedupeKey: `txn-midnight:${txn.id}`,
          category: "midnight_activity",
          severity: "critical",
          lockScreenTitle: "FinGuard Sleep Guard · Late-Night Activity",
          lockScreenBody:
            "Financial activity occurred during your Sleep Guard hours. Open FinGuard AI to review.",
          privateTitle: `Sleep Guard Alert (${txn.transactionTime} IST)`,
          privateBody: `${formatINR(txn.amountPaise)} debit to ${txn.merchant} detected during your Sleep Guard monitoring window.`,
          actionHref: `${prefix}/security`,
          createdAtIso: txn.timestampIso || nowIso,
        });
      }
    }

    // (1) Suspicious Transaction
    if (
      !dismissedOrSafe &&
      (txn.riskTier === "high" ||
        (txn.riskScore ?? 0) >= 60 ||
        txn.riskStatus === "marked_suspicious")
    ) {
      pushCandidate({
        dedupeKey: `txn-suspicious:${txn.id}`,
        category: "suspicious_transaction",
        severity:
          txn.riskTier === "high" || (txn.riskScore ?? 0) >= 75
            ? "critical"
            : "warning",
        lockScreenTitle: "FinGuard Shield · Unusual Transaction Alert",
        lockScreenBody:
          "A transaction triggered anomaly indicators and needs your review in FinGuard AI.",
        privateTitle: `Review Unusual Payment: ${txn.merchant}`,
        privateBody: `${formatINR(txn.amountPaise)} (${txn.paymentMode.toUpperCase()}) scored ${txn.riskScore ?? 65}/100 risk. ${txn.riskExplanation ?? "Review details in FinGuard Shield."}`,
        actionHref: `${prefix}/security`,
        createdAtIso: txn.timestampIso || nowIso,
      });
    }

    // (3) Large or Unusual Payment
    if (
      txn.kind === "expense" &&
      !dismissedOrSafe &&
      !txn.linkedObligationId &&
      txn.amountPaise >= largeThreshold
    ) {
      pushCandidate({
        dedupeKey: `txn-large:${txn.id}`,
        category: "large_unusual_payment",
        severity: "warning",
        lockScreenTitle: "FinGuard AI · High-Value Outflow Recorded",
        lockScreenBody:
          "A payment above your single-transaction threshold was recorded. Tap to inspect.",
        privateTitle: `High-Value Outflow: ${txn.merchant}`,
        privateBody: `${formatINR(txn.amountPaise)} expense exceeded your ${formatINR(largeThreshold)} single-payment alert threshold.`,
        actionHref: `${prefix}/transactions`,
        createdAtIso: txn.timestampIso || nowIso,
      });
    }

    // (6) Verified Salary Credit
    const isVerifiedSalary =
      txn.kind === "income" &&
      (txn.category === "salary" || txn.detailedCategory === "salary") &&
      txn.cycleMonth === ledger.config.activeCycleMonth &&
      txn.verificationStatus !== "pending_verification" &&
      txn.verificationStatus !== "conflicting_evidence";

    if (isVerifiedSalary) {
      pushCandidate({
        dedupeKey: `salary-credit:${txn.cycleMonth}:${txn.id}`,
        category: "salary_credited",
        severity: "positive",
        lockScreenTitle: "FinGuard AI · Salary Cycle Updated",
        lockScreenBody:
          "Your salary deposit and monthly bill reservations have been updated in FinGuard AI.",
        privateTitle: `Salary Credited (${txn.cycleMonth})`,
        privateBody: `${formatINR(txn.amountPaise)} credited from ${txn.merchant}. Essential commitments and savings goals are virtually reserved.`,
        actionHref: prefix || "/dashboard",
        createdAtIso: txn.timestampIso || nowIso,
      });
    }
  }

  // 4: Fraudulent Messages, Phishing & Unverified Refund-Pressure Claims
  for (const inbox of ledger.inboxItems ?? []) {
    if (inbox.resolutionStatus === "dismissed") continue;

    const isFraudOrQuarantined =
      inbox.classification === "suspicious_message" ||
      inbox.resolutionStatus === "security_quarantined" ||
      inbox.riskTier === "high" ||
      inbox.riskScore >= 55;

    if (isFraudOrQuarantined) {
      pushCandidate({
        dedupeKey: `inbox-fraud:${inbox.id}`,
        category: "fraud_phishing_alert",
        severity: "critical",
        lockScreenTitle: "FinGuard Shield · Scam & Phishing Warning",
        lockScreenBody:
          "A suspicious financial message or payment request was quarantined. Review safely in FinGuard AI.",
        privateTitle: `Suspicious Message Quarantined (${inbox.merchantOrCounterparty})`,
        privateBody: `${inbox.reconciliationExplanation || inbox.sanitizedSummary}`,
        actionHref: `${prefix}/inbox`,
        createdAtIso: inbox.createdAtIso || nowIso,
      });
    }
  }

  // 5: Overspending & Low Safe-to-Spend Balance
  const hasFinancialData =
    ledger.accounts.length > 0 || ledger.config.monthlyNetSalaryPaise > 0;
  if (hasFinancialData) {
    const breakdown = calculateSafeToSpend(ledger);
    const lowThresholdPaise = Math.max(
      500_000, // ₹5,000
      Math.round(ledger.config.monthlyNetSalaryPaise * 0.12)
    );

    if (breakdown.isShortfall) {
      pushCandidate({
        dedupeKey: `sts-shortfall:${ledger.config.activeCycleMonth}`,
        category: "low_safe_to_spend",
        severity: "critical",
        lockScreenTitle: "FinGuard AI · Spending Shortfall Warning",
        lockScreenBody:
          "Projected monthly commitments exceed current liquid reserves. Open FinGuard AI to review options.",
        privateTitle: "Projected Cycle Shortfall Detected",
        privateBody: `Safe-to-Spend is -${formatINR(breakdown.shortfallAmountPaise)} after protecting savings and unpaid bills across ${breakdown.daysUntilNextSalary} days until payday.`,
        actionHref: prefix || "/dashboard",
        createdAtIso: nowIso,
      });
    } else if (
      breakdown.safeToSpendPaise > 0 &&
      breakdown.safeToSpendPaise <= lowThresholdPaise
    ) {
      pushCandidate({
        dedupeKey: `sts-low-buffer:${ledger.config.activeCycleMonth}`,
        category: "low_safe_to_spend",
        severity: "warning",
        lockScreenTitle: "FinGuard AI · Low Safe-to-Spend Buffer",
        lockScreenBody:
          "Your discretionary spending buffer is running low before payday. Tap to check daily pacing.",
        privateTitle: "Safe-to-Spend Buffer Running Low",
        privateBody: `${formatINR(breakdown.safeToSpendPaise)} remaining (${formatINR(breakdown.dailySpendingAllowancePaise)}/day for ${breakdown.daysUntilNextSalary} days until next salary).`,
        actionHref: prefix || "/dashboard",
        createdAtIso: nowIso,
      });
    }
  }

  // 7: EMI & Credit Card Due Dates (due within 7 days or overdue)
  for (const card of ledger.creditCards) {
    if (card.statementDuePaise <= 0) continue;
    const daysLeft = daysBetweenIsoDates(refDateIso, card.dueDateIso);
    if (daysLeft <= 7) {
      pushCandidate({
        dedupeKey: `due-cc:${card.id}:${card.dueDateIso.slice(0, 10)}`,
        category: "emi_card_due",
        severity: daysLeft <= 2 ? "critical" : "warning",
        lockScreenTitle: "FinGuard AI · Credit Card Payment Reminder",
        lockScreenBody:
          "An upcoming credit card statement due date is approaching. Open FinGuard AI for details.",
        privateTitle: `${card.issuerName} ${card.cardName} Due ${daysLeft <= 0 ? "Today/Overdue" : `in ${daysLeft}d`}`,
        privateBody: `${formatINR(card.statementDuePaise)} statement balance due on ${card.dueDateIso.slice(0, 10)} (${card.maskedCardNumber}).`,
        actionHref: prefix || "/dashboard",
        createdAtIso: nowIso,
      });
    }
  }

  for (const loan of ledger.loans) {
    if (!loan.nextDueDateIso || loan.monthlyEmiPaise <= 0) continue;
    const daysLeft = daysBetweenIsoDates(refDateIso, loan.nextDueDateIso);
    if (daysLeft <= 7) {
      pushCandidate({
        dedupeKey: `due-emi:${loan.id}:${loan.nextDueDateIso.slice(0, 10)}`,
        category: "emi_card_due",
        severity: daysLeft <= 2 ? "critical" : "info",
        lockScreenTitle: "FinGuard AI · Upcoming EMI Schedule",
        lockScreenBody:
          "A scheduled loan EMI deduction date is approaching. Open FinGuard AI to verify account balance.",
        privateTitle: `${loan.lenderName} ${loan.loanType} EMI (${daysLeft <= 0 ? "Due Now" : `in ${daysLeft}d`})`,
        privateBody: `${formatINR(loan.monthlyEmiPaise)} monthly EMI scheduled for ${loan.nextDueDateIso.slice(0, 10)}.`,
        actionHref: prefix || "/dashboard",
        createdAtIso: nowIso,
      });
    }
  }

  // 9: Upcoming Recurring Bills (excluding loan_emi & credit_card_due to prevent duplicate alerts)
  for (const ob of ledger.obligations) {
    if (ob.category === "loan_emi" || ob.category === "credit_card_due") {
      continue;
    }
    const unpaidPaise = Math.max(0, ob.allocatedPaise - ob.paidPaise);
    if (unpaidPaise <= 0) continue;

    const daysLeft = daysBetweenIsoDates(refDateIso, ob.dueDateIso);
    if (daysLeft <= 7) {
      pushCandidate({
        dedupeKey: `bill-upcoming:${ob.id}:${ob.dueDateIso.slice(0, 10)}`,
        category: "upcoming_recurring_bill",
        severity: daysLeft <= 2 ? "warning" : "info",
        lockScreenTitle: "FinGuard AI · Upcoming Bill Reservation",
        lockScreenBody:
          "A reserved essential bill is due soon. Open FinGuard AI to review your upcoming obligations.",
        privateTitle: `Upcoming Bill: ${ob.title} (${daysLeft <= 0 ? "Due Now" : `in ${daysLeft}d`})`,
        privateBody: `${formatINR(unpaidPaise)} unpaid reservation due on ${ob.dueDateIso.slice(0, 10)}.`,
        actionHref: prefix || "/dashboard",
        createdAtIso: nowIso,
      });
    }
  }

  // 8: Savings Goal Milestones (25%, 50%, 75%, 100%)
  for (const goal of ledger.goals ?? []) {
    if (goal.targetAmountPaise <= 0) continue;
    const pct = Math.floor(
      (goal.existingSavedPaise / goal.targetAmountPaise) * 100
    );
    const milestone =
      pct >= 100 ? 100 : pct >= 75 ? 75 : pct >= 50 ? 50 : pct >= 25 ? 25 : 0;

    if (milestone >= 25) {
      pushCandidate({
        dedupeKey: `goal-milestone:${goal.id}:${milestone}`,
        category: "savings_goal_progress",
        severity: "positive",
        lockScreenTitle: "FinGuard AI · Savings Milestone Reached",
        lockScreenBody: `You reached the ${milestone}% milestone on one of your savings goals. Open FinGuard AI to celebrate.`,
        privateTitle: `${goal.title}: ${milestone}% Milestone Achieved`,
        privateBody: `${formatINR(goal.existingSavedPaise)} saved toward your ${formatINR(goal.targetAmountPaise)} target (${pct}%).`,
        actionHref: prefix || "/dashboard",
        createdAtIso: goal.updatedAtIso || nowIso,
      });
    }
  }

  const mergedNotifications = [...newlyGenerated, ...existingNotifications].sort(
    (a, b) =>
      new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime()
  );

  return {
    mergedNotifications,
    newlyGenerated,
  };
}

export function buildTestNotificationItem(params: {
  workspaceMode: "personal" | "demo";
  deliveryChannel: NotificationDeliveryChannel;
  fcmMessageId?: string;
}): FinGuardNotificationItem {
  const nowIso = new Date().toISOString();
  const stamp = Date.now();
  const prefix = routePrefix(params.workspaceMode);

  return {
    id: `notif-test-${stamp}`,
    dedupeKey: `system-test:${stamp}`,
    category: "system_test",
    severity: "info",
    lockScreenTitle: "FinGuard AI · Test Push Verified",
    lockScreenBody:
      "Privacy-safe lock-screen mode is active. Sensitive balances and account numbers are hidden.",
    privateTitle:
      params.deliveryChannel === "fcm_http_v1"
        ? "FCM HTTP v1 Test Push Dispatched"
        : params.deliveryChannel === "browser_local_sw"
          ? "Browser Service Worker Test Alert Delivered"
          : "In-App Test Notification Recorded",
    privateBody:
      params.deliveryChannel === "fcm_http_v1"
        ? `Delivered via Firebase Cloud Messaging HTTP v1 (${params.fcmMessageId ?? "verified"}). Lock-screen preview hid all rupee balances.`
        : params.deliveryChannel === "browser_local_sw"
          ? "Rendered via /firebase-messaging-sw.js with privacy-safe lock-screen scrubbing."
          : "Recorded in FinGuard Notification Center with privacy-safe lock-screen formatting.",
    actionHref:
      params.workspaceMode === "demo" ? `${prefix}/security` : "/settings",
    deliveryChannel: params.deliveryChannel,
    fcmMessageId: params.fcmMessageId,
    createdAtIso: nowIso,
    readAtIso: null,
  };
}
