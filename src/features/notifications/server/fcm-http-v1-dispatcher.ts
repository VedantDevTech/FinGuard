import "server-only";
import crypto from "node:crypto";
import {
  getFirebaseAdminDb,
  getFirebaseAdminMessaging,
  resolveExplicitFirebaseProjectId,
} from "@/lib/firebase/admin";
import {
  decryptOAuthTokenPayload,
  encryptOAuthTokenPayload,
  type EncryptedTokenEnvelope,
} from "@/lib/security/token-encryption";
import {
  maskFcmTokenPreview,
  sanitizeLockScreenText,
} from "@/features/notifications/engine/notification-engine";
import type {
  FcmDispatchResult,
  FcmRegisteredDevice,
  NotificationCategory,
  NotificationSeverity,
} from "@/features/notifications/types";

interface StoredServerDeviceRecord {
  deviceId: string;
  tokenPreview: string;
  encryptedToken: EncryptedTokenEnvelope;
  deviceLabel: string;
  platform: "web" | "android";
  enabled: boolean;
  createdAtIso: string;
  updatedAtIso: string;
  lastSeenAtIso: string;
}

const globalForFcmRegistry = globalThis as typeof globalThis & {
  __finguardFcmDeviceVault?: Map<string, Map<string, StoredServerDeviceRecord>>;
  __finguardFcmDedupeVault?: Map<string, number>;
};

function getVaultSecretKey(): string {
  const configured = process.env.OAUTH_TOKEN_ENCRYPTION_KEY?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  // Ephemeral process-scoped fallback key for encrypted in-memory token storage
  const fallback =
    process.env.FIREBASE_PROJECT_ID?.trim() || "finguard-c7d39-default";
  return crypto
    .createHash("sha256")
    .update(`finguard-fcm-vault:${fallback}`)
    .digest("hex");
}

function getUserDeviceMap(uid: string): Map<string, StoredServerDeviceRecord> {
  if (!globalForFcmRegistry.__finguardFcmDeviceVault) {
    globalForFcmRegistry.__finguardFcmDeviceVault = new Map();
  }
  let userMap = globalForFcmRegistry.__finguardFcmDeviceVault.get(uid);
  if (!userMap) {
    userMap = new Map();
    globalForFcmRegistry.__finguardFcmDeviceVault.set(uid, userMap);
  }
  return userMap;
}

function getDedupeMap(): Map<string, number> {
  if (!globalForFcmRegistry.__finguardFcmDedupeVault) {
    globalForFcmRegistry.__finguardFcmDedupeVault = new Map();
  }
  return globalForFcmRegistry.__finguardFcmDedupeVault;
}

function sanitizeRelativeActionHref(rawHref: string): string {
  const trimmed = rawHref.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return "/dashboard";
  }
  return trimmed.slice(0, 180);
}

/**
 * Registers or refreshes an authenticated user's FCM token server-side
 * (encrypted with AES-256-GCM in memory and mirrored to Admin Firestore when configured).
 */
export async function registerUserFcmDeviceServer(params: {
  uid: string;
  deviceId: string;
  fcmToken: string;
  deviceLabel: string;
  platform: "web" | "android";
}): Promise<FcmRegisteredDevice> {
  const nowIso = new Date().toISOString();
  const userMap = getUserDeviceMap(params.uid);
  const existing = userMap.get(params.deviceId);
  const encryptedToken = encryptOAuthTokenPayload(
    params.fcmToken.trim(),
    getVaultSecretKey()
  );
  const tokenPreview = maskFcmTokenPreview(params.fcmToken);

  const record: StoredServerDeviceRecord = {
    deviceId: params.deviceId,
    tokenPreview,
    encryptedToken,
    deviceLabel: params.deviceLabel.trim().slice(0, 100) || "Web Browser",
    platform: params.platform,
    enabled: true,
    createdAtIso: existing?.createdAtIso ?? nowIso,
    updatedAtIso: nowIso,
    lastSeenAtIso: nowIso,
  };
  userMap.set(params.deviceId, record);

  const adminDb = getFirebaseAdminDb();
  if (adminDb) {
    try {
      await adminDb
        .collection("users")
        .doc(params.uid)
        .collection("fcmDevices")
        .doc(params.deviceId)
        .set(
          {
            deviceId: record.deviceId,
            tokenPreview: record.tokenPreview,
            fcmToken: params.fcmToken.trim(),
            deviceLabel: record.deviceLabel,
            platform: record.platform,
            permissionState: "granted",
            enabled: true,
            createdAtIso: record.createdAtIso,
            updatedAtIso: nowIso,
            lastSeenAtIso: nowIso,
          },
          { merge: true }
        );
    } catch {
      // Cross-project Admin Firestore writes are optional because authenticated client SDK
      // also persists directly to owner-isolated `users/{uid}/fcmDevices/{deviceId}`.
    }
  }

  return {
    deviceId: record.deviceId,
    tokenPreview: record.tokenPreview,
    deviceLabel: record.deviceLabel,
    platform: record.platform,
    permissionState: "granted",
    enabled: true,
    createdAtIso: record.createdAtIso,
    updatedAtIso: record.updatedAtIso,
    lastSeenAtIso: record.lastSeenAtIso,
  };
}

export async function removeUserFcmDeviceServer(params: {
  uid: string;
  deviceId: string;
}): Promise<boolean> {
  const userMap = getUserDeviceMap(params.uid);
  const existed = userMap.delete(params.deviceId);

  const adminDb = getFirebaseAdminDb();
  if (adminDb) {
    try {
      await adminDb
        .collection("users")
        .doc(params.uid)
        .collection("fcmDevices")
        .doc(params.deviceId)
        .delete();
    } catch {
      // Client SDK handles primary deletion on cross-project deployments
    }
  }

  return existed;
}

export function listUserFcmDevicesServer(uid: string): FcmRegisteredDevice[] {
  const userMap = getUserDeviceMap(uid);
  return Array.from(userMap.values()).map((rec) => ({
    deviceId: rec.deviceId,
    tokenPreview: rec.tokenPreview,
    deviceLabel: rec.deviceLabel,
    platform: rec.platform,
    permissionState: "granted",
    enabled: rec.enabled,
    createdAtIso: rec.createdAtIso,
    updatedAtIso: rec.updatedAtIso,
    lastSeenAtIso: rec.lastSeenAtIso,
  }));
}

/**
 * Dispatches a privacy-safe push notification via official Firebase Cloud Messaging HTTP v1
 * (`firebase-admin/messaging` -> `https://fcm.googleapis.com/v1/projects/{projectId}/messages:send`).
 *
 * Never exposes secret keys, never sends sensitive financial balances to lock screens,
 * prevents duplicate `dedupeKey` delivery, and reports cross-project IAM status transparently.
 */
export async function dispatchFcmHttpV1Notification(params: {
  uid: string;
  dedupeKey: string;
  category: NotificationCategory;
  severity: NotificationSeverity;
  lockScreenTitle: string;
  lockScreenBody: string;
  actionHref: string;
  /** Verified owner device tokens passed from the authenticated client session (supports scale-to-zero Cloud Run) */
  ownerVerifiedDevices?: Array<{ deviceId: string; fcmToken: string }>;
  bypassDedupe?: boolean;
}): Promise<FcmDispatchResult> {
  const dedupeMap = getDedupeMap();
  const nowMs = Date.now();
  // Prune expired dedupe entries (> 24h)
  for (const [k, exp] of dedupeMap.entries()) {
    if (exp < nowMs) dedupeMap.delete(k);
  }

  const scopedDedupeKey = `${params.uid}:${params.dedupeKey}`;
  if (!params.bypassDedupe && dedupeMap.has(scopedDedupeKey)) {
    return {
      deliveredViaFcmHttpV1: false,
      status: "deduplicated_skipped",
      firebaseProjectId: resolveExplicitFirebaseProjectId(),
      credentialSource: "unconfigured",
      deliveredCount: 0,
      failedCount: 0,
      messageIds: [],
      staleDeviceIds: [],
      diagnosticMessage:
        "Duplicate notification suppressed by server deduplication guard.",
    };
  }

  // Merge server-vault tokens for `uid` + owner-supplied active device tokens
  const candidateTargets = new Map<string, string>(); // deviceId -> fcmToken
  const userMap = getUserDeviceMap(params.uid);
  for (const rec of userMap.values()) {
    if (!rec.enabled) continue;
    try {
      const decrypted = decryptOAuthTokenPayload(
        rec.encryptedToken,
        getVaultSecretKey()
      );
      if (decrypted) {
        candidateTargets.set(rec.deviceId, decrypted);
      }
    } catch {
      // ignore corrupted entry
    }
  }

  for (const supplied of params.ownerVerifiedDevices ?? []) {
    const cleanToken = supplied.fcmToken.trim();
    if (cleanToken.length >= 30) {
      candidateTargets.set(supplied.deviceId, cleanToken);
    }
  }

  const { messaging, projectId, credentialSource } = getFirebaseAdminMessaging();

  if (candidateTargets.size === 0) {
    return {
      deliveredViaFcmHttpV1: false,
      status: "no_active_devices",
      firebaseProjectId: projectId,
      credentialSource,
      deliveredCount: 0,
      failedCount: 0,
      messageIds: [],
      staleDeviceIds: [],
      diagnosticMessage:
        "No active FCM Web Push device tokens are registered for this account yet.",
    };
  }

  if (!messaging || !projectId) {
    return {
      deliveredViaFcmHttpV1: false,
      status: "admin_credentials_unconfigured",
      firebaseProjectId: projectId,
      credentialSource,
      deliveredCount: 0,
      failedCount: candidateTargets.size,
      messageIds: [],
      staleDeviceIds: [],
      diagnosticMessage:
        "FCM HTTP v1 server credentials are not configured in this environment. Set FIREBASE_USE_ADC=true (with roles/firebasemessaging.admin on finguard-c7d39) or FIREBASE_SERVICE_ACCOUNT_JSON.",
    };
  }

  // Enforce strict lock-screen privacy scrubbing on server BEFORE calling FCM HTTP v1
  const safeTitle = sanitizeLockScreenText(
    params.lockScreenTitle,
    "FinGuard AI · Financial Alert"
  );
  const safeBody = sanitizeLockScreenText(
    params.lockScreenBody,
    "Open FinGuard AI to review your latest financial update."
  );
  const safeHref = sanitizeRelativeActionHref(params.actionHref);
  const createdAtIso = new Date().toISOString();

  const messageIds: string[] = [];
  const staleDeviceIds: string[] = [];
  let crossProjectIamBlocked = false;
  let lastErrorSummary = "";

  for (const [deviceId, token] of candidateTargets.entries()) {
    try {
      const messageId = await messaging.send({
        token,
        notification: {
          title: safeTitle,
          body: safeBody,
        },
        data: {
          dedupeKey: params.dedupeKey,
          category: params.category,
          severity: params.severity,
          lockScreenTitle: safeTitle,
          lockScreenBody: safeBody,
          actionHref: safeHref,
          createdAtIso,
        },
        webpush: {
          headers: {
            Urgency: params.severity === "critical" ? "high" : "normal",
            TTL: "86400",
          },
          notification: {
            title: safeTitle,
            body: safeBody,
            icon: "/finguard-logo.png",
            badge: "/finguard-logo.png",
            tag: `finguard:${params.dedupeKey}`,
            renotify: false,
          },
          fcmOptions: {
            link: safeHref,
          },
        },
      });
      messageIds.push(messageId);
    } catch (err) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code?: unknown }).code)
          : "";
      const msg = err instanceof Error ? err.message : String(err);

      if (
        code === "messaging/registration-token-not-registered" ||
        code === "messaging/invalid-registration-token" ||
        msg.includes("UNREGISTERED")
      ) {
        staleDeviceIds.push(deviceId);
        userMap.delete(deviceId);
      } else if (
        code === "messaging/authentication-error" ||
        code === "messaging/third-party-auth-error" ||
        msg.includes("PERMISSION_DENIED") ||
        msg.includes("cloudmessaging.messages.create") ||
        msg.includes("403") ||
        msg.includes("401") ||
        msg.includes("Could not load the default credentials")
      ) {
        crossProjectIamBlocked = true;
        lastErrorSummary =
          "Cross-project IAM permission required: grant Cloud Run service account roles/firebasemessaging.admin on Firebase project finguard-c7d39.";
      } else {
        lastErrorSummary = code || "FCM HTTP v1 send error";
      }
    }
  }

  if (messageIds.length > 0) {
    dedupeMap.set(scopedDedupeKey, nowMs + 24 * 60 * 60 * 1000);
    return {
      deliveredViaFcmHttpV1: true,
      status: "delivered_fcm_http_v1",
      firebaseProjectId: projectId,
      credentialSource,
      deliveredCount: messageIds.length,
      failedCount: candidateTargets.size - messageIds.length,
      messageIds,
      staleDeviceIds,
      diagnosticMessage: `Dispatched ${messageIds.length} push notification(s) via FCM HTTP v1 (${projectId}).`,
    };
  }

  if (staleDeviceIds.length === candidateTargets.size) {
    return {
      deliveredViaFcmHttpV1: false,
      status: "stale_tokens_pruned",
      firebaseProjectId: projectId,
      credentialSource,
      deliveredCount: 0,
      failedCount: staleDeviceIds.length,
      messageIds: [],
      staleDeviceIds,
      diagnosticMessage:
        "Registered FCM device token expired or was unregistered; pruned stale device record.",
    };
  }

  if (crossProjectIamBlocked) {
    return {
      deliveredViaFcmHttpV1: false,
      status: "cross_project_iam_required",
      firebaseProjectId: projectId,
      credentialSource,
      deliveredCount: 0,
      failedCount: candidateTargets.size,
      messageIds: [],
      staleDeviceIds,
      diagnosticMessage: lastErrorSummary,
    };
  }

  return {
    deliveredViaFcmHttpV1: false,
    status: "dispatch_error",
    firebaseProjectId: projectId,
    credentialSource,
    deliveredCount: 0,
    failedCount: candidateTargets.size,
    messageIds: [],
    staleDeviceIds,
    diagnosticMessage:
      lastErrorSummary || "Unable to complete FCM HTTP v1 push request.",
  };
}
