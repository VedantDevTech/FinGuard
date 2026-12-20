"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bell,
  BellRing,
  CheckCheck,
  EyeOff,
  Loader2,
  Lock,
  Moon,
  Send,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-context";
import {
  getBrowserNotificationPermission,
  getOrCreateBrowserDeviceId,
  registerFcmDeviceWithExplicitConsent,
  showPrivacySafeLocalSwNotification,
  subscribeForegroundPushMessages,
} from "@/features/notifications/client/fcm-browser-client";
import {
  buildDefaultNotificationPreferences,
  buildTestNotificationItem,
  deriveNotificationsFromLedger,
} from "@/features/notifications/engine/notification-engine";
import type {
  FcmDispatchResult,
  FcmRegisteredDevice,
  FinGuardNotificationItem,
  NotificationCategory,
} from "@/features/notifications/types";
import {
  clearUserNotificationsInFirestore,
  deleteUserFcmDeviceFromFirestore,
  loadUserFinancialWorkspace,
  markUserNotificationsReadInFirestore,
  upsertUserFcmDeviceInFirestore,
  upsertUserNotificationsInFirestore,
} from "@/features/persistence/firestore-ledger-service";
import { useFinGuardStore } from "@/store/use-finguard-store";

interface NotificationBellCenterProps {
  workspaceMode: "demo" | "personal";
}

type FilterTab = "all" | "unread" | "security" | "bills";

const CATEGORY_LABELS: Record<NotificationCategory, string> = {
  suspicious_transaction: "Suspicious Activity",
  midnight_activity: "Sleep Guard",
  large_unusual_payment: "High-Value Outflow",
  fraud_phishing_alert: "Scam & Phishing",
  low_safe_to_spend: "Safe-to-Spend Guardrail",
  salary_credited: "Salary Cycle",
  emi_card_due: "EMI & Card Due",
  savings_goal_progress: "Savings Milestone",
  upcoming_recurring_bill: "Recurring Bill",
  system_test: "Test Verification",
};

function isSecurityCategory(cat: NotificationCategory): boolean {
  return (
    cat === "suspicious_transaction" ||
    cat === "midnight_activity" ||
    cat === "large_unusual_payment" ||
    cat === "fraud_phishing_alert"
  );
}

export function NotificationBellCenter({
  workspaceMode,
}: NotificationBellCenterProps) {
  const router = useRouter();
  const { user, getIdToken } = useAuth();

  // Demo store bindings
  const demoLedger = useFinGuardStore((s) => s.ledger);
  const demoPrefs = useFinGuardStore((s) => s.demoNotificationPreferences);
  const syncDemoNotifications = useFinGuardStore((s) => s.syncDemoNotifications);
  const prependDemoNotification = useFinGuardStore(
    (s) => s.prependDemoNotification
  );
  const markDemoNotificationRead = useFinGuardStore(
    (s) => s.markDemoNotificationRead
  );
  const markAllDemoNotificationsRead = useFinGuardStore(
    (s) => s.markAllDemoNotificationsRead
  );
  const clearDemoNotifications = useFinGuardStore(
    (s) => s.clearDemoNotifications
  );
  const upsertDemoFcmDevice = useFinGuardStore((s) => s.upsertDemoFcmDevice);

  // Personal workspace state
  const [personalNotifications, setPersonalNotifications] = useState<
    FinGuardNotificationItem[]
  >([]);
  const [personalDevices, setPersonalDevices] = useState<FcmRegisteredDevice[]>(
    []
  );

  // Shared UI states
  const [open, setOpen] = useState(false);
  const [filterTab, setFilterTab] = useState<FilterTab>("all");
  const [showLockScreenPreview, setShowLockScreenPreview] = useState(false);
  const [browserPermission, setBrowserPermission] = useState<
    NotificationPermission | "unsupported"
  >("default");
  const [enablingPush, setEnablingPush] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<{
    tone: "emerald" | "amber" | "red";
    text: string;
  } | null>(null);
  const [foregroundBanner, setForegroundBanner] = useState<{
    title: string;
    body: string;
    actionHref: string;
  } | null>(null);

  useEffect(() => {
    setBrowserPermission(getBrowserNotificationPermission());
  }, [open]);

  // Demo mode: deterministically derive alerts whenever demo ledger changes
  useEffect(() => {
    if (workspaceMode !== "demo") return;
    syncDemoNotifications();
  }, [
    workspaceMode,
    demoLedger.transactions.length,
    demoLedger.inboxItems?.length,
    demoLedger.obligations,
    demoLedger.goals?.length,
    demoLedger.config.protectedSavingsPaise,
    syncDemoNotifications,
  ]);

  // Personal mode: load notifications & registered devices, evaluate new ledger alerts
  const refreshPersonalNotifications = useCallback(async () => {
    if (workspaceMode !== "personal" || !user?.uid || !user.emailVerified) {
      return;
    }
    try {
      const ws = await loadUserFinancialWorkspace(user.uid, user.displayName);
      const prefs = buildDefaultNotificationPreferences(
        ws.preferences.notifications
      );
      const { mergedNotifications, newlyGenerated } =
        deriveNotificationsFromLedger({
          ledger: ws.ledger,
          existingNotifications: ws.ledger.notifications ?? [],
          preferences: prefs,
          workspaceMode: "personal",
        });

      setPersonalDevices(ws.ledger.fcmDevices ?? []);
      setPersonalNotifications(mergedNotifications);

      if (newlyGenerated.length > 0) {
        await upsertUserNotificationsInFirestore(user.uid, newlyGenerated).catch(
          () => null
        );
      }
    } catch {
      // Non-blocking header widget
    }
  }, [user, workspaceMode]);

  useEffect(() => {
    void refreshPersonalNotifications();
  }, [refreshPersonalNotifications]);

  // Subscribe to foreground FCM Web Push messages
  useEffect(() => {
    const unsubscribe = subscribeForegroundPushMessages((incoming) => {
      setForegroundBanner({
        title: incoming.title,
        body: incoming.body,
        actionHref: incoming.actionHref,
      });
      window.setTimeout(() => setForegroundBanner(null), 6500);

      const liveItem: FinGuardNotificationItem = {
        id: `notif-live-${Date.now()}`,
        dedupeKey: incoming.dedupeKey,
        category:
          (incoming.category as NotificationCategory | undefined) ??
          "system_test",
        severity:
          incoming.severity === "critical" ||
          incoming.severity === "warning" ||
          incoming.severity === "positive"
            ? incoming.severity
            : "info",
        lockScreenTitle: incoming.title,
        lockScreenBody: incoming.body,
        privateTitle: incoming.title,
        privateBody: incoming.body,
        actionHref: incoming.actionHref,
        deliveryChannel: "fcm_http_v1",
        createdAtIso: new Date().toISOString(),
        readAtIso: null,
      };

      if (workspaceMode === "demo") {
        prependDemoNotification(liveItem);
      } else {
        setPersonalNotifications((prev) =>
          prev.some((n) => n.dedupeKey === liveItem.dedupeKey)
            ? prev
            : [liveItem, ...prev]
        );
      }
    });
    return unsubscribe;
  }, [prependDemoNotification, workspaceMode]);

  const notifications = useMemo(
    () =>
      workspaceMode === "demo"
        ? (demoLedger.notifications ?? [])
        : personalNotifications,
    [demoLedger.notifications, personalNotifications, workspaceMode]
  );

  const activeDevices =
    workspaceMode === "demo"
      ? (demoLedger.fcmDevices ?? [])
      : personalDevices;

  const currentBrowserDeviceId =
    typeof window !== "undefined" ? getOrCreateBrowserDeviceId() : "web-ssr";
  const isCurrentDeviceRegistered = activeDevices.some(
    (d) => d.deviceId === currentBrowserDeviceId && d.enabled
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.readAtIso).length,
    [notifications]
  );

  const filteredNotifications = useMemo(() => {
    return notifications.filter((item) => {
      if (filterTab === "unread") return !item.readAtIso;
      if (filterTab === "security") return isSecurityCategory(item.category);
      if (filterTab === "bills") return !isSecurityCategory(item.category);
      return true;
    });
  }, [filterTab, notifications]);

  const handleEnablePushConsent = async () => {
    setEnablingPush(true);
    setStatusFeedback(null);
    try {
      const idToken =
        workspaceMode === "personal" && user ? await getIdToken() : null;
      const result = await registerFcmDeviceWithExplicitConsent({ idToken });
      setBrowserPermission(result.permission);

      if (!result.ok || !result.device) {
        setStatusFeedback({
          tone: "amber",
          text:
            result.errorReason ||
            "Browser push permission was not granted.",
        });
        return;
      }

      if (workspaceMode === "personal" && user) {
        await upsertUserFcmDeviceInFirestore(user.uid, result.device).catch(
          () => null
        );
        setPersonalDevices((prev) => [
          result.device!,
          ...prev.filter((d) => d.deviceId !== result.device!.deviceId),
        ]);
      } else {
        upsertDemoFcmDevice(result.device);
      }

      setStatusFeedback({
        tone: "emerald",
        text: `FCM Web Push enabled on ${result.device.deviceLabel} (${result.device.tokenPreview}).`,
      });
    } finally {
      setEnablingPush(false);
    }
  };

  const handleSendTestNotification = async () => {
    setSendingTest(true);
    setStatusFeedback(null);
    try {
      // Personal Authenticated Mode -> Attempt genuine FCM HTTP v1 server push first
      if (workspaceMode === "personal" && user) {
        const idToken = await getIdToken();
        const ownerVerifiedDevices = personalDevices
          .filter((d) => d.enabled && d.fcmToken)
          .map((d) => ({ deviceId: d.deviceId, fcmToken: d.fcmToken! }));

        if (idToken && ownerVerifiedDevices.length > 0) {
          const testDedupeKey = `system-test:${Date.now()}`;
          const res = await fetch("/api/notifications/send", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({
              kind: "test",
              dedupeKey: testDedupeKey,
              category: "system_test",
              severity: "info",
              lockScreenTitle: "FinGuard AI · Test Push Verified",
              lockScreenBody:
                "Privacy-safe lock-screen mode is active. Sensitive rupee amounts are hidden.",
              actionHref: "/settings",
              ownerVerifiedDevices,
            }),
          });

          if (res.ok) {
            const dispatch = (await res.json()) as FcmDispatchResult;

            if (dispatch.staleDeviceIds?.length) {
              for (const staleId of dispatch.staleDeviceIds) {
                await deleteUserFcmDeviceFromFirestore(
                  user.uid,
                  staleId
                ).catch(() => null);
              }
              setPersonalDevices((prev) =>
                prev.filter((d) => !dispatch.staleDeviceIds.includes(d.deviceId))
              );
            }

            if (dispatch.deliveredViaFcmHttpV1) {
              const item = buildTestNotificationItem({
                workspaceMode: "personal",
                deliveryChannel: "fcm_http_v1",
                fcmMessageId: dispatch.messageIds[0],
              });
              setPersonalNotifications((prev) => [item, ...prev]);
              await upsertUserNotificationsInFirestore(user.uid, [item]).catch(
                () => null
              );
              setStatusFeedback({
                tone: "emerald",
                text: `Delivered via FCM HTTP v1 (${dispatch.messageIds[0] ?? "verified"}).`,
              });
              return;
            }

            // Honest reporting if cross-project IAM is pending — never fake FCM HTTP v1 delivery
            const swShown = await showPrivacySafeLocalSwNotification({
              lockScreenTitle: "FinGuard AI · Local SW Test Preview",
              lockScreenBody:
                "Privacy-safe lock-screen mode active. Grant roles/firebasemessaging.admin on finguard-c7d39 for cloud FCM HTTP v1.",
              dedupeKey: testDedupeKey,
              actionHref: "/settings",
            });

            const fallbackItem = buildTestNotificationItem({
              workspaceMode: "personal",
              deliveryChannel: swShown ? "browser_local_sw" : "in_app_only",
            });
            setPersonalNotifications((prev) => [fallbackItem, ...prev]);
            await upsertUserNotificationsInFirestore(user.uid, [
              fallbackItem,
            ]).catch(() => null);

            setStatusFeedback({
              tone: "amber",
              text: `${dispatch.diagnosticMessage}${swShown ? " Triggered local Service Worker preview instead." : ""}`,
            });
            return;
          }
        }
      }

      // Demo Mode or No Registered FCM Device yet -> Local Service Worker / In-App Test Preview
      const swDelivered = await showPrivacySafeLocalSwNotification({
        lockScreenTitle: "FinGuard AI · Privacy-Safe Test Alert",
        lockScreenBody:
          "Lock-screen scrubbing verified: balances, rupee amounts, and card numbers stay hidden.",
        dedupeKey: `demo-test-${Date.now()}`,
        actionHref: workspaceMode === "demo" ? "/demo/security" : "/settings",
      });

      const testItem = buildTestNotificationItem({
        workspaceMode,
        deliveryChannel: swDelivered ? "browser_local_sw" : "in_app_only",
      });

      if (workspaceMode === "demo") {
        prependDemoNotification(testItem);
      } else if (user) {
        setPersonalNotifications((prev) => [testItem, ...prev]);
        await upsertUserNotificationsInFirestore(user.uid, [testItem]).catch(
          () => null
        );
      }

      setForegroundBanner({
        title: testItem.lockScreenTitle,
        body: testItem.lockScreenBody,
        actionHref: testItem.actionHref,
      });
      window.setTimeout(() => setForegroundBanner(null), 5000);

      setStatusFeedback({
        tone: "emerald",
        text: swDelivered
          ? "Test alert rendered via Browser Service Worker (/firebase-messaging-sw.js) and recorded in Notification History."
          : workspaceMode === "demo"
            ? "Test alert recorded in Demo Notification History (enable Browser Push above to test OS Service Worker alerts)."
            : "In-app test alert recorded. Enable Push Alerts on this browser to register an FCM token.",
      });
    } finally {
      setSendingTest(false);
    }
  };

  const handleMarkRead = async (item: FinGuardNotificationItem) => {
    if (!item.readAtIso) {
      if (workspaceMode === "demo") {
        markDemoNotificationRead(item.id);
      } else if (user) {
        const nowIso = new Date().toISOString();
        setPersonalNotifications((prev) =>
          prev.map((n) =>
            n.id === item.id ? { ...n, readAtIso: nowIso } : n
          )
        );
        await markUserNotificationsReadInFirestore(user.uid, [item.id]).catch(
          () => null
        );
      }
    }
    setOpen(false);
    router.push(item.actionHref);
  };

  const handleMarkAllRead = async () => {
    const unreadIds = notifications
      .filter((n) => !n.readAtIso)
      .map((n) => n.id);
    if (unreadIds.length === 0) return;

    if (workspaceMode === "demo") {
      markAllDemoNotificationsRead();
    } else if (user) {
      const nowIso = new Date().toISOString();
      setPersonalNotifications((prev) =>
        prev.map((n) => (n.readAtIso ? n : { ...n, readAtIso: nowIso }))
      );
      await markUserNotificationsReadInFirestore(user.uid, unreadIds).catch(
        () => null
      );
    }
  };

  const handleClearAll = async () => {
    const allIds = notifications.map((n) => n.id);
    if (allIds.length === 0) return;

    if (workspaceMode === "demo") {
      clearDemoNotifications();
    } else if (user) {
      setPersonalNotifications([]);
      await clearUserNotificationsInFirestore(user.uid, allIds).catch(
        () => null
      );
    }
  };

  return (
    <>
      {/* Foreground Push Toast Banner */}
      {foregroundBanner && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-4 top-20 z-50 w-88 max-w-[calc(100vw-2rem)] rounded-2xl border border-[#00B44C]/35 bg-[#041335] p-4 text-white shadow-xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#00B44C]/20 text-[#00B44C]">
                <BellRing className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold tracking-tight text-white">
                  {foregroundBanner.title}
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-300">
                  {foregroundBanner.body}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const href = foregroundBanner.actionHref;
                    setForegroundBanner(null);
                    router.push(href);
                  }}
                  className="mt-1.5 text-[11px] font-semibold text-[#00B44C] hover:underline"
                >
                  Inspect in FinGuard →
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setForegroundBanner(null)}
              aria-label="Dismiss notification banner"
              className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Header Bell Trigger with Unread Counter */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-label={`Notifications (${unreadCount} unread)`}
          aria-expanded={open}
          className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-[#041335] transition hover:bg-slate-50"
        >
          <Bell className="h-4 w-4 text-[#041335]" />
          {unreadCount > 0 && (
            <span
              data-testid="notification-unread-badge"
              className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#007A38] px-1 text-[10px] font-bold text-white shadow-xs"
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>

        {/* Slide-Over / Popover Notification Center */}
        {open && (
          <>
            <div
              className="fixed inset-0 z-40 bg-[#041335]/20 backdrop-blur-[1px]"
              onClick={() => setOpen(false)}
            />
            <div
              role="dialog"
              aria-label="FinGuard Notification Center"
              className="fixed inset-x-3 top-16 z-50 flex max-h-[82vh] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-108"
            >
              {/* Top Header */}
              <div className="border-b border-slate-100 bg-[#F7F9FC] px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#041335] text-white">
                      <BellRing className="h-3.5 w-3.5 text-[#00B44C]" />
                    </span>
                    <div>
                      <h2 className="text-sm font-semibold text-[#041335]">
                        Notification Center
                      </h2>
                      <p className="text-[11px] text-[#64748B]">
                        {unreadCount} unread · Privacy-safe lock-screen guard
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleMarkAllRead()}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[#007A38] hover:bg-[#00B44C]/10"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        <span>Mark all read</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      aria-label="Close notifications"
                      className="rounded-md p-1 text-slate-500 hover:bg-slate-200/70"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Push Consent & Send Test Notification Controls */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-white px-3 py-2">
                  <div className="flex items-center gap-2 text-xs">
                    <Smartphone className="h-3.5 w-3.5 text-[#007A38]" />
                    <span className="font-medium text-[#041335]">
                      {isCurrentDeviceRegistered &&
                      browserPermission === "granted"
                        ? "FCM Web Push Active"
                        : browserPermission === "denied"
                          ? "Browser Push Blocked"
                          : "Web Push Off"}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {(!isCurrentDeviceRegistered ||
                      browserPermission !== "granted") &&
                      browserPermission !== "unsupported" && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={enablingPush}
                          onClick={() => void handleEnablePushConsent()}
                          className="h-7 px-2.5 text-[11px]"
                        >
                          {enablingPush ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <BellRing className="h-3 w-3 text-[#007A38]" />
                          )}
                          <span>Enable Push</span>
                        </Button>
                      )}

                    <Button
                      type="button"
                      size="sm"
                      variant="default"
                      disabled={sendingTest}
                      onClick={() => void handleSendTestNotification()}
                      className="h-7 px-2.5 text-[11px]"
                    >
                      {sendingTest ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Send className="h-3 w-3" />
                      )}
                      <span>Send Test Notification</span>
                    </Button>
                  </div>
                </div>

                {statusFeedback && (
                  <p
                    role="status"
                    className={`mt-2 rounded-lg border px-2.5 py-1.5 text-[11px] leading-snug ${
                      statusFeedback.tone === "emerald"
                        ? "border-[#00B44C]/30 bg-[#00B44C]/10 text-[#007A38]"
                        : statusFeedback.tone === "amber"
                          ? "border-amber-200 bg-amber-50 text-amber-900"
                          : "border-red-200 bg-red-50 text-red-800"
                    }`}
                  >
                    {statusFeedback.text}
                  </p>
                )}

                {/* Filter Tabs + Lock-Screen Preview Toggle */}
                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { id: "all", label: "All" },
                        { id: "unread", label: `Unread (${unreadCount})` },
                        { id: "security", label: "Shield" },
                        { id: "bills", label: "Bills & Cycle" },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setFilterTab(tab.id)}
                        className={`rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                          filterTab === tab.id
                            ? "bg-[#041335] text-white"
                            : "text-[#64748B] hover:bg-slate-200/70 hover:text-[#041335]"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowLockScreenPreview((p) => !p)}
                    title="Preview how alerts appear on locked OS screens without sensitive balances"
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-medium transition ${
                      showLockScreenPreview
                        ? "border-[#007A38] bg-[#00B44C]/10 text-[#007A38]"
                        : "border-slate-200 bg-white text-[#64748B] hover:text-[#041335]"
                    }`}
                  >
                    <EyeOff className="h-3 w-3" />
                    <span>Lock-Screen View</span>
                  </button>
                </div>
              </div>

              {/* Notification List */}
              <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
                {filteredNotifications.length === 0 ? (
                  <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
                    <Lock className="h-7 w-7 text-slate-300" />
                    <p className="mt-2 text-xs font-semibold text-[#041335]">
                      No notifications in this view
                    </p>
                    <p className="mt-1 text-[11px] text-[#64748B]">
                      FinGuard monitors Sleep Guard hours, suspicious messages,
                      Safe-to-Spend buffers, salary credits, and upcoming dues.
                    </p>
                  </div>
                ) : (
                  filteredNotifications.slice(0, 35).map((item) => {
                    const isUnread = !item.readAtIso;
                    const displayedTitle = showLockScreenPreview
                      ? item.lockScreenTitle
                      : item.privateTitle;
                    const displayedBody = showLockScreenPreview
                      ? item.lockScreenBody
                      : item.privateBody;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => void handleMarkRead(item)}
                        className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50 ${
                          isUnread ? "bg-[#00B44C]/[0.035]" : "bg-white"
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                            item.severity === "critical"
                              ? "bg-red-50 text-red-600"
                              : item.severity === "warning"
                                ? "bg-amber-50 text-amber-600"
                                : item.severity === "positive"
                                  ? "bg-[#00B44C]/15 text-[#007A38]"
                                  : "bg-slate-100 text-[#041335]"
                          }`}
                        >
                          {item.category === "midnight_activity" ? (
                            <Moon className="h-3.5 w-3.5" />
                          ) : item.category === "fraud_phishing_alert" ||
                            item.category === "suspicious_transaction" ? (
                            <ShieldAlert className="h-3.5 w-3.5" />
                          ) : item.category === "low_safe_to_spend" ? (
                            <AlertTriangle className="h-3.5 w-3.5" />
                          ) : item.category === "salary_credited" ||
                            item.category === "savings_goal_progress" ? (
                            <Sparkles className="h-3.5 w-3.5" />
                          ) : (
                            <Wallet className="h-3.5 w-3.5" />
                          )}
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                              {CATEGORY_LABELS[item.category]}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {item.deliveryChannel === "fcm_http_v1" && (
                                <Badge
                                  variant="emerald"
                                  className="px-1.5 py-0 text-[9px]"
                                >
                                  FCM v1
                                </Badge>
                              )}
                              {item.deliveryChannel === "browser_local_sw" && (
                                <Badge
                                  variant="muted"
                                  className="px-1.5 py-0 text-[9px]"
                                >
                                  SW Alert
                                </Badge>
                              )}
                              {isUnread && (
                                <span
                                  aria-label="Unread"
                                  className="h-2 w-2 rounded-full bg-[#00B44C]"
                                />
                              )}
                            </div>
                          </div>

                          <p className="mt-0.5 text-xs font-semibold text-[#041335]">
                            {displayedTitle}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-[#475569]">
                            {displayedBody}
                          </p>
                          <p className="mt-1 text-[10px] text-slate-400">
                            {new Date(item.createdAtIso).toLocaleString(
                              "en-IN",
                              {
                                day: "2-digit",
                                month: "short",
                                hour: "2-digit",
                                minute: "2-digit",
                              }
                            )}
                          </p>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between border-t border-slate-100 bg-[#F7F9FC] px-4 py-2.5 text-[11px]">
                {workspaceMode === "personal" ? (
                  <Link
                    href="/settings"
                    onClick={() => setOpen(false)}
                    className="font-medium text-[#007A38] hover:underline"
                  >
                    Manage devices &amp; 9 alert rules →
                  </Link>
                ) : (
                  <span className="text-[#64748B]">
                    Demo mode · {demoPrefs.privacyLockScreenMasking !== false ? "Lock-screen amounts hidden" : "Standard preview"}
                  </span>
                )}

                {notifications.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleClearAll()}
                    className="inline-flex items-center gap-1 text-slate-500 hover:text-red-600"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Clear history</span>
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
