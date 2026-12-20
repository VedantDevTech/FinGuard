"use client";

import {
  deleteToken,
  getToken,
  onMessage,
  type MessagePayload,
} from "firebase/messaging";
import {
  getFirebaseClientMessaging,
  getFirebaseClientVapidKey,
  hydrateRuntimeFirebasePublicConfig,
} from "@/lib/firebase/client";
import {
  maskFcmTokenPreview,
  sanitizeLockScreenText,
} from "@/features/notifications/engine/notification-engine";
import type { FcmRegisteredDevice } from "@/features/notifications/types";

const DEVICE_ID_STORAGE_KEY = "finguard-fcm-device-id-v1";

export function getOrCreateBrowserDeviceId(): string {
  if (typeof window === "undefined") return "web-ssr";
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && existing.length >= 8) {
      return existing;
    }
    const randomSuffix =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID().slice(0, 12)
        : Math.random().toString(36).slice(2, 12);
    const created = `web-${randomSuffix}`;
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return `web-session-${Date.now().toString(36)}`;
  }
}

export function detectBrowserDeviceLabel(): string {
  if (typeof navigator === "undefined") return "Web Browser";
  const ua = navigator.userAgent || "";
  const browser = ua.includes("Edg/")
    ? "Microsoft Edge"
    : ua.includes("Chrome/") && !ua.includes("Edg/")
      ? "Google Chrome"
      : ua.includes("Firefox/")
        ? "Mozilla Firefox"
        : ua.includes("Safari/") && !ua.includes("Chrome/")
          ? "Apple Safari"
          : "Web Browser";

  const os = ua.includes("Windows")
    ? "Windows"
    : ua.includes("Android")
      ? "Android"
      : ua.includes("iPhone") || ua.includes("iPad")
        ? "iOS"
        : ua.includes("Mac OS X")
          ? "macOS"
          : ua.includes("Linux")
            ? "Linux"
            : "Desktop";

  return `${browser} on ${os}`;
}

export function getBrowserNotificationPermission():
  | NotificationPermission
  | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return window.Notification.permission;
}

export async function ensureFirebaseMessagingServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (
    typeof window === "undefined" ||
    !("serviceWorker" in navigator)
  ) {
    return null;
  }

  try {
    const reg = await navigator.serviceWorker.register(
      "/firebase-messaging-sw.js",
      { scope: "/" }
    );
    await navigator.serviceWorker.ready;
    return reg;
  } catch {
    return null;
  }
}

export interface FcmConsentRegistrationResult {
  ok: boolean;
  permission: NotificationPermission | "unsupported";
  device?: FcmRegisteredDevice;
  errorReason?: string;
}

/**
 * Requests explicit browser notification consent, registers `/firebase-messaging-sw.js`,
 * obtains an FCM Web Push token using `NEXT_PUBLIC_FIREBASE_VAPID_KEY`, and registers
 * it with the authenticated server endpoint.
 */
export async function registerFcmDeviceWithExplicitConsent(params: {
  idToken?: string | null;
}): Promise<FcmConsentRegistrationResult> {
  const currentPerm = getBrowserNotificationPermission();
  if (currentPerm === "unsupported") {
    return {
      ok: false,
      permission: "unsupported",
      errorReason: "This browser does not support Web Push notifications.",
    };
  }

  // Explicit user-initiated permission prompt
  const permission = await window.Notification.requestPermission();
  if (permission !== "granted") {
    return {
      ok: false,
      permission,
      errorReason:
        permission === "denied"
          ? "Browser notification permission is blocked. Enable notifications in your browser site settings to receive push alerts."
          : "Notification permission prompt was dismissed.",
    };
  }

  const swReg = await ensureFirebaseMessagingServiceWorker();
  if (!swReg) {
    return {
      ok: false,
      permission,
      errorReason:
        "Could not activate /firebase-messaging-sw.js service worker.",
    };
  }

  await hydrateRuntimeFirebasePublicConfig();
  const vapidKey = getFirebaseClientVapidKey();
  if (!vapidKey) {
    return {
      ok: false,
      permission,
      errorReason: "NEXT_PUBLIC_FIREBASE_VAPID_KEY is not configured.",
    };
  }

  const messaging = await getFirebaseClientMessaging();
  if (!messaging) {
    return {
      ok: false,
      permission,
      errorReason:
        "Firebase Cloud Messaging is unavailable in this browser context (HTTPS or localhost required).",
    };
  }

  try {
    const fcmToken = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: swReg,
    });

    if (!fcmToken) {
      return {
        ok: false,
        permission,
        errorReason: "Firebase Cloud Messaging did not return a registration token.",
      };
    }

    const nowIso = new Date().toISOString();
    const deviceId = getOrCreateBrowserDeviceId();
    const deviceLabel = detectBrowserDeviceLabel();

    const localDeviceRecord: FcmRegisteredDevice = {
      deviceId,
      tokenPreview: maskFcmTokenPreview(fcmToken),
      fcmToken,
      deviceLabel,
      platform: "web",
      permissionState: "granted",
      enabled: true,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
      lastSeenAtIso: nowIso,
    };

    if (params.idToken) {
      await fetch("/api/notifications/token", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${params.idToken}`,
        },
        body: JSON.stringify({
          deviceId,
          fcmToken,
          deviceLabel,
          platform: "web",
        }),
      }).catch(() => null);
    }

    return {
      ok: true,
      permission: "granted",
      device: localDeviceRecord,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      permission,
      errorReason: msg.includes("messaging/")
        ? `Firebase Messaging registration failed (${msg.slice(0, 90)}).`
        : "Unable to complete FCM Web Push subscription.",
    };
  }
}

/**
 * Deletes the browser's FCM token and removes the server registration.
 */
export async function revokeFcmBrowserDevice(params: {
  deviceId: string;
  isCurrentBrowser: boolean;
  idToken?: string | null;
}): Promise<void> {
  if (params.isCurrentBrowser) {
    try {
      const messaging = await getFirebaseClientMessaging();
      if (messaging) {
        await deleteToken(messaging);
      }
      if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.getRegistration("/");
        const sub = await reg?.pushManager.getSubscription();
        if (sub) {
          await sub.unsubscribe();
        }
      }
    } catch {
      // Ignore cleanup race if token already expired
    }
  }

  if (params.idToken) {
    await fetch("/api/notifications/token", {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${params.idToken}`,
      },
      body: JSON.stringify({ deviceId: params.deviceId }),
    }).catch(() => null);
  }
}

/**
 * Subscribes to foreground FCM push messages via `onMessage` and Service Worker
 * `postMessage` bridge, deduplicating incoming payloads.
 */
export function subscribeForegroundPushMessages(
  onForegroundAlert: (payload: {
    dedupeKey: string;
    title: string;
    body: string;
    actionHref: string;
    category?: string;
    severity?: string;
  }) => void
): () => void {
  let cancelled = false;
  let unsubscribeSdk: (() => void) | null = null;
  const recentKeys = new Set<string>();

  const emitOnce = (raw: {
    dedupeKey?: string;
    title?: string;
    body?: string;
    actionHref?: string;
    category?: string;
    severity?: string;
  }) => {
    if (cancelled) return;
    const key = raw.dedupeKey || `${raw.title ?? ""}:${raw.body ?? ""}`;
    if (recentKeys.has(key)) return;
    recentKeys.add(key);
    window.setTimeout(() => recentKeys.delete(key), 15_000);

    onForegroundAlert({
      dedupeKey: key,
      title: sanitizeLockScreenText(
        raw.title || "FinGuard AI · Financial Alert",
        "FinGuard AI · Financial Alert"
      ),
      body: sanitizeLockScreenText(
        raw.body || "You have a new financial alert in FinGuard AI.",
        "You have a new financial alert in FinGuard AI."
      ),
      actionHref: raw.actionHref || "/dashboard",
      category: raw.category,
      severity: raw.severity,
    });
  };

  void getFirebaseClientMessaging().then((messaging) => {
    if (!messaging || cancelled) return;
    unsubscribeSdk = onMessage(messaging, (payload: MessagePayload) => {
      emitOnce({
        dedupeKey: payload.data?.dedupeKey || payload.messageId,
        title:
          payload.data?.lockScreenTitle ||
          payload.notification?.title ||
          "FinGuard AI · Financial Alert",
        body:
          payload.data?.lockScreenBody ||
          payload.notification?.body ||
          "Open FinGuard AI to review your alert.",
        actionHref: payload.data?.actionHref || "/dashboard",
        category: payload.data?.category,
        severity: payload.data?.severity,
      });
    });
  });

  const swListener = (event: MessageEvent) => {
    const data = event.data as Record<string, unknown> | null;
    if (!data || data.isFirebaseMessaging !== true) return;
    if (data.messageType !== "push-received") return;
    const nestedData = (data.data as Record<string, string> | undefined) ?? {};
    const nestedNotif =
      (data.notification as Record<string, string> | undefined) ?? {};

    emitOnce({
      dedupeKey:
        nestedData.dedupeKey ||
        (typeof data.fcmMessageId === "string" ? data.fcmMessageId : undefined),
      title: nestedData.lockScreenTitle || nestedNotif.title,
      body: nestedData.lockScreenBody || nestedNotif.body,
      actionHref: nestedData.actionHref || "/dashboard",
      category: nestedData.category,
      severity: nestedData.severity,
    });
  };

  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
    navigator.serviceWorker.addEventListener("message", swListener);
  }

  return () => {
    cancelled = true;
    unsubscribeSdk?.();
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.removeEventListener("message", swListener);
    }
  };
}

/**
 * Triggers a local privacy-safe Service Worker OS notification when browser
 * permission has been granted (used for explicit user-triggered SW previews).
 */
export async function showPrivacySafeLocalSwNotification(params: {
  lockScreenTitle: string;
  lockScreenBody: string;
  dedupeKey: string;
  actionHref: string;
}): Promise<boolean> {
  if (getBrowserNotificationPermission() !== "granted") {
    return false;
  }
  const swReg = await ensureFirebaseMessagingServiceWorker();
  if (!swReg) return false;

  const safeTitle = sanitizeLockScreenText(
    params.lockScreenTitle,
    "FinGuard AI · Financial Alert"
  );
  const safeBody = sanitizeLockScreenText(
    params.lockScreenBody,
    "Open FinGuard AI to review your financial alert."
  );

  try {
    if (swReg.active) {
      swReg.active.postMessage({
        type: "FINGUARD_SHOW_PRIVACY_SAFE_SW_NOTIFICATION",
        lockScreenTitle: safeTitle,
        lockScreenBody: safeBody,
        dedupeKey: params.dedupeKey,
        actionHref: params.actionHref,
      });
      return true;
    }
    await swReg.showNotification(safeTitle, {
      body: safeBody,
      icon: "/finguard-logo.png",
      badge: "/finguard-logo.png",
      tag: `finguard:${params.dedupeKey}`,
    });
    return true;
  } catch {
    return false;
  }
}
