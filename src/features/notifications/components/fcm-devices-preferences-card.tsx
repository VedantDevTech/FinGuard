"use client";

import React, { useEffect, useState } from "react";
import {
  BellRing,
  Check,
  EyeOff,
  Loader2,
  Lock,
  Send,
  Smartphone,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useAuth } from "@/features/auth/auth-context";
import type { NotificationPreferences } from "@/features/finance/types";
import {
  getBrowserNotificationPermission,
  getOrCreateBrowserDeviceId,
  registerFcmDeviceWithExplicitConsent,
  revokeFcmBrowserDevice,
  showPrivacySafeLocalSwNotification,
} from "@/features/notifications/client/fcm-browser-client";
import {
  buildDefaultNotificationPreferences,
  buildTestNotificationItem,
} from "@/features/notifications/engine/notification-engine";
import type {
  FcmDispatchResult,
  FcmRegisteredDevice,
} from "@/features/notifications/types";
import {
  deleteUserFcmDeviceFromFirestore,
  upsertUserFcmDeviceInFirestore,
  upsertUserNotificationsInFirestore,
} from "@/features/persistence/firestore-ledger-service";
import { useFinGuardStore } from "@/store/use-finguard-store";

interface FcmDevicesPreferencesCardProps {
  workspaceMode: "demo" | "personal";
  personalDevices?: FcmRegisteredDevice[];
  onPersonalDevicesChange?: (next: FcmRegisteredDevice[]) => void;
  personalPreferences?: NotificationPreferences;
  onSavePersonalPreferences?: (next: NotificationPreferences) => Promise<void>;
}

const NINE_GRANULAR_TOGGLES = [
  {
    key: "suspiciousTransactions",
    label: "Suspicious transactions",
    hint: "High-risk anomaly indicators & merchant velocity spikes",
  },
  {
    key: "midnightActivity",
    label: "Midnight financial activity (Sleep Guard)",
    hint: "Payments occurring during configured sleeping hours",
  },
  {
    key: "largeUnusualPayments",
    label: "Large or unusual payments",
    hint: "Outflows exceeding your single-payment monitoring threshold",
  },
  {
    key: "fraudAndPhishing",
    label: "Fraudulent messages & phishing",
    hint: "Scam SMS/emails, fake KYC links & unverified refund traps",
  },
  {
    key: "lowSafeToSpend",
    label: "Overspending & low Safe-to-Spend",
    hint: "Discretionary buffer low or projected payday shortfall",
  },
  {
    key: "salaryCredits",
    label: "Salary credits & cycle rollover",
    hint: "Verified salary deposits & automatic bill reservations",
  },
  {
    key: "emiAndCardDues",
    label: "EMI & credit card due dates",
    hint: "Upcoming loan EMIs and statement payment deadlines",
  },
  {
    key: "savingsGoalProgress",
    label: "Savings goal progress",
    hint: "25%, 50%, 75% and 100% virtual savings milestones",
  },
  {
    key: "upcomingRecurringBills",
    label: "Upcoming recurring bills",
    hint: "Rent, utilities, insurance & essential bill reminders",
  },
] as const;

const EMPTY_DEVICES: FcmRegisteredDevice[] = [];

export function FcmDevicesPreferencesCard({
  workspaceMode,
  personalDevices = EMPTY_DEVICES,
  onPersonalDevicesChange,
  personalPreferences,
  onSavePersonalPreferences,
}: FcmDevicesPreferencesCardProps) {
  const { user, getIdToken } = useAuth();

  const rawDemoDevices = useFinGuardStore((s) => s.ledger.fcmDevices);
  const demoDevices = rawDemoDevices ?? EMPTY_DEVICES;
  const upsertDemoFcmDevice = useFinGuardStore((s) => s.upsertDemoFcmDevice);
  const removeDemoFcmDevice = useFinGuardStore((s) => s.removeDemoFcmDevice);
  const prependDemoNotification = useFinGuardStore(
    (s) => s.prependDemoNotification
  );
  const demoPrefs = useFinGuardStore((s) => s.demoNotificationPreferences);
  const updateDemoPrefs = useFinGuardStore(
    (s) => s.updateDemoNotificationPreferences
  );

  const [permission, setPermission] = useState<
    NotificationPermission | "unsupported"
  >("default");
  const [currentDeviceId, setCurrentDeviceId] = useState("web-ssr");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{
    tone: "emerald" | "amber" | "red";
    text: string;
  } | null>(null);

  const effectivePrefs = buildDefaultNotificationPreferences(
    workspaceMode === "personal" ? personalPreferences : demoPrefs
  );
  const [draftPrefs, setDraftPrefs] =
    useState<NotificationPreferences>(effectivePrefs);

  useEffect(() => {
    setPermission(getBrowserNotificationPermission());
    setCurrentDeviceId(getOrCreateBrowserDeviceId());
  }, []);

  useEffect(() => {
    setDraftPrefs(
      buildDefaultNotificationPreferences(
        workspaceMode === "personal" ? personalPreferences : demoPrefs
      )
    );
  }, [demoPrefs, personalPreferences, workspaceMode]);

  const devices = workspaceMode === "personal" ? personalDevices : demoDevices;

  const handleEnableDevice = async () => {
    setBusyAction("enable");
    setStatusBanner(null);
    try {
      const idToken =
        workspaceMode === "personal" && user ? await getIdToken() : null;
      const res = await registerFcmDeviceWithExplicitConsent({ idToken });
      setPermission(res.permission);

      if (!res.ok || !res.device) {
        setStatusBanner({
          tone: "amber",
          text:
            res.errorReason ||
            "Browser push permission was not granted.",
        });
        return;
      }

      if (workspaceMode === "personal" && user) {
        await upsertUserFcmDeviceInFirestore(user.uid, res.device).catch(
          () => null
        );
        onPersonalDevicesChange?.([
          res.device,
          ...personalDevices.filter((d) => d.deviceId !== res.device!.deviceId),
        ]);
      } else {
        upsertDemoFcmDevice(res.device);
      }

      setStatusBanner({
        tone: "emerald",
        text: `Registered ${res.device.deviceLabel} (${res.device.tokenPreview}) via Firebase Cloud Messaging.`,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRemoveDevice = async (device: FcmRegisteredDevice) => {
    setBusyAction(`remove-${device.deviceId}`);
    setStatusBanner(null);
    try {
      const isCurrentBrowser = device.deviceId === currentDeviceId;
      const idToken =
        workspaceMode === "personal" && user ? await getIdToken() : null;

      await revokeFcmBrowserDevice({
        deviceId: device.deviceId,
        isCurrentBrowser,
        idToken,
      });

      if (workspaceMode === "personal" && user) {
        await deleteUserFcmDeviceFromFirestore(
          user.uid,
          device.deviceId
        ).catch(() => null);
        onPersonalDevicesChange?.(
          personalDevices.filter((d) => d.deviceId !== device.deviceId)
        );
      } else {
        removeDemoFcmDevice(device.deviceId);
      }

      setStatusBanner({
        tone: "emerald",
        text: `Removed push registration for ${device.deviceLabel}.`,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleDeviceEnabled = async (device: FcmRegisteredDevice) => {
    const updated: FcmRegisteredDevice = {
      ...device,
      enabled: !device.enabled,
      updatedAtIso: new Date().toISOString(),
    };
    if (workspaceMode === "personal" && user) {
      await upsertUserFcmDeviceInFirestore(user.uid, updated).catch(() => null);
      onPersonalDevicesChange?.(
        personalDevices.map((d) =>
          d.deviceId === device.deviceId ? updated : d
        )
      );
    } else {
      upsertDemoFcmDevice(updated);
    }
  };

  const handleSendTestPush = async () => {
    setBusyAction("test");
    setStatusBanner(null);
    try {
      if (workspaceMode === "personal" && user) {
        const idToken = await getIdToken();
        const ownerVerifiedDevices = personalDevices
          .filter((d) => d.enabled && d.fcmToken)
          .map((d) => ({ deviceId: d.deviceId, fcmToken: d.fcmToken! }));

        if (idToken && ownerVerifiedDevices.length > 0) {
          const dedupeKey = `settings-test:${Date.now()}`;
          const res = await fetch("/api/notifications/send", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({
              kind: "test",
              dedupeKey,
              category: "system_test",
              severity: "info",
              lockScreenTitle: "FinGuard AI · Test Push Verified",
              lockScreenBody:
                "Privacy-safe lock-screen mode is active. Sensitive balances and account numbers remain hidden.",
              actionHref: "/settings",
              ownerVerifiedDevices,
            }),
          });

          if (res.ok) {
            const dispatch = (await res.json()) as FcmDispatchResult;
            if (dispatch.deliveredViaFcmHttpV1) {
              const item = buildTestNotificationItem({
                workspaceMode: "personal",
                deliveryChannel: "fcm_http_v1",
                fcmMessageId: dispatch.messageIds[0],
              });
              await upsertUserNotificationsInFirestore(user.uid, [item]).catch(
                () => null
              );
              setStatusBanner({
                tone: "emerald",
                text: `Delivered live push via FCM HTTP v1 (${dispatch.messageIds[0] ?? "verified"}).`,
              });
              return;
            }

            const swDelivered = await showPrivacySafeLocalSwNotification({
              lockScreenTitle: "FinGuard AI · Local SW Test Alert",
              lockScreenBody:
                "Lock-screen privacy guard verified. Grant roles/firebasemessaging.admin on finguard-c7d39 for cloud FCM HTTP v1.",
              dedupeKey,
              actionHref: "/settings",
            });
            const fallbackItem = buildTestNotificationItem({
              workspaceMode: "personal",
              deliveryChannel: swDelivered ? "browser_local_sw" : "in_app_only",
            });
            await upsertUserNotificationsInFirestore(user.uid, [
              fallbackItem,
            ]).catch(() => null);

            setStatusBanner({
              tone: "amber",
              text: `${dispatch.diagnosticMessage}${swDelivered ? " Rendered local Service Worker preview." : ""}`,
            });
            return;
          }
        }
      }

      // Demo mode or before registering FCM token
      const swShown = await showPrivacySafeLocalSwNotification({
        lockScreenTitle: "FinGuard AI · Privacy-Safe Test Alert",
        lockScreenBody:
          "Sensitive rupee balances, account numbers, and UPI IDs are automatically stripped from OS lock screens.",
        dedupeKey: `sw-test-${Date.now()}`,
        actionHref: workspaceMode === "demo" ? "/demo/security" : "/settings",
      });

      const testItem = buildTestNotificationItem({
        workspaceMode,
        deliveryChannel: swShown ? "browser_local_sw" : "in_app_only",
      });

      if (workspaceMode === "demo") {
        prependDemoNotification(testItem);
      } else if (user) {
        await upsertUserNotificationsInFirestore(user.uid, [testItem]).catch(
          () => null
        );
      }

      setStatusBanner({
        tone: "emerald",
        text: swShown
          ? "Delivered privacy-safe test alert via /firebase-messaging-sw.js and recorded in Notification Center."
          : "Recorded privacy-safe test alert in Notification Center (click Enable Push Alerts first to allow OS browser notifications).",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSavePrefs = async () => {
    setBusyAction("save-prefs");
    try {
      const synced: NotificationPreferences = {
        ...draftPrefs,
        billReminders:
          draftPrefs.upcomingRecurringBills !== false ||
          draftPrefs.emiAndCardDues !== false,
        shortfallAlerts: draftPrefs.lowSafeToSpend !== false,
        unusualSpendAlerts:
          draftPrefs.suspiciousTransactions !== false ||
          draftPrefs.midnightActivity !== false ||
          draftPrefs.largeUnusualPayments !== false ||
          draftPrefs.fraudAndPhishing !== false,
      };

      if (workspaceMode === "personal" && onSavePersonalPreferences) {
        await onSavePersonalPreferences(synced);
      } else {
        updateDemoPrefs(synced);
      }

      setStatusBanner({
        tone: "emerald",
        text: "Saved all 9 financial notification rules and lock-screen privacy preferences.",
      });
    } catch {
      setStatusBanner({
        tone: "red",
        text: "Could not save notification preferences.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <BellRing className="h-4 w-4 text-[#007A38]" />
              <span>
                Firebase Cloud Messaging (HTTP v1), Devices &amp; Privacy Guard
              </span>
            </CardTitle>
            <CardDescription>
              Explicit-consent Web Push alerts with automatic lock-screen balance
              masking and duplicate suppression.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={permission === "granted" ? "emerald" : "muted"}
              className="text-[11px]"
            >
              Browser Permission: {permission}
            </Badge>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busyAction !== null || permission === "unsupported"}
              onClick={() => void handleEnableDevice()}
            >
              {busyAction === "enable" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Smartphone className="h-3.5 w-3.5 text-[#007A38]" />
              )}
              <span>Enable Push Alerts on This Browser</span>
            </Button>

            <Button
              type="button"
              size="sm"
              variant="default"
              disabled={busyAction !== null}
              onClick={() => void handleSendTestPush()}
            >
              {busyAction === "test" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              <span>Send Test Notification</span>
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {statusBanner && (
          <div
            role="status"
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              statusBanner.tone === "emerald"
                ? "border-[#00B44C]/35 bg-[#00B44C]/10 text-[#007A38]"
                : statusBanner.tone === "amber"
                  ? "border-amber-200 bg-amber-50 text-amber-900"
                  : "border-red-200 bg-red-50 text-red-800"
            }`}
          >
            {statusBanner.text}
          </div>
        )}

        {/* Lock-Screen Privacy Comparison */}
        <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/90 bg-[#F7F9FC] p-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#007A38]">
              <EyeOff className="h-3.5 w-3.5" />
              <span>OS Lock-Screen Push Preview (Privacy Scrubbed)</span>
            </div>
            <p className="mt-1.5 text-xs font-semibold text-[#041335]">
              FinGuard Sleep Guard · Late-Night Activity
            </p>
            <p className="mt-0.5 text-[11px] text-[#64748B]">
              Financial activity occurred during your Sleep Guard hours. Open
              FinGuard AI to review.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#041335]">
              <Lock className="h-3.5 w-3.5 text-[#007A38]" />
              <span>Authenticated In-App Notification Center</span>
            </div>
            <p className="mt-1.5 text-xs font-semibold text-[#041335]">
              Sleep Guard Alert (02:14 IST)
            </p>
            <p className="mt-0.5 text-[11px] text-[#64748B]">
              ₹35,000 debit to Unknown Electronics Merchant detected during your
              Sleep Guard monitoring window.
            </p>
          </div>
        </div>

        {/* Registered Devices */}
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
            Registered Push Devices ({devices.length})
          </h3>
          {devices.length === 0 ? (
            <p className="mt-2 rounded-xl border border-dashed border-slate-200 px-4 py-3 text-xs text-[#64748B]">
              No browsers or devices registered yet. Click{" "}
              <strong className="text-[#041335]">
                Enable Push Alerts on This Browser
              </strong>{" "}
              above to grant explicit browser consent and register your VAPID
              FCM token.
            </p>
          ) : (
            <div className="mt-2.5 space-y-2">
              {devices.map((dev) => {
                const isCurrent = dev.deviceId === currentDeviceId;
                return (
                  <div
                    key={dev.deviceId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-white px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <Smartphone className="h-4 w-4 text-[#007A38]" />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-[#041335]">
                            {dev.deviceLabel}
                          </span>
                          {isCurrent && (
                            <Badge variant="emerald" className="text-[10px]">
                              This Browser
                            </Badge>
                          )}
                          {!dev.enabled && (
                            <Badge variant="muted" className="text-[10px]">
                              Paused
                            </Badge>
                          )}
                        </div>
                        <p className="text-[11px] font-mono text-[#64748B]">
                          Token {dev.tokenPreview} · Updated{" "}
                          {new Date(dev.updatedAtIso).toLocaleDateString(
                            "en-IN"
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleToggleDeviceEnabled(dev)}
                        className="h-7 px-2.5 text-[11px]"
                      >
                        {dev.enabled ? "Pause" : "Resume"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyAction === `remove-${dev.deviceId}`}
                        onClick={() => void handleRemoveDevice(dev)}
                        className="h-7 px-2.5 text-[11px] text-red-600 hover:text-red-700"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Remove</span>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 9 Granular Financial Event Toggles */}
        <div>
          <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#64748B]">
            Financial &amp; Security Alert Triggers (9 Categories)
          </h3>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {NINE_GRANULAR_TOGGLES.map((item) => {
              const checked = draftPrefs[item.key] !== false;
              return (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200/90 bg-[#F7F9FC] p-3 transition hover:border-slate-300"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setDraftPrefs({
                        ...draftPrefs,
                        [item.key]: e.target.checked,
                      })
                    }
                    className="mt-0.5 h-4 w-4 rounded accent-[#007A38]"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#041335]">
                      {item.label}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-[#64748B]">
                      {item.hint}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>

          <div className="mt-4 flex justify-end">
            <Button
              type="button"
              size="sm"
              variant="default"
              disabled={busyAction === "save-prefs"}
              onClick={() => void handleSavePrefs()}
            >
              <Check className="h-3.5 w-3.5" />
              <span>
                {busyAction === "save-prefs"
                  ? "Saving..."
                  : "Save Notification Rules"}
              </span>
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
