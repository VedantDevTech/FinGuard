/**
 * FinGuard AI — Firebase Cloud Messaging Service Worker (/firebase-messaging-sw.js)
 *
 * Security & Privacy Invariants:
 * 1. Zero API keys or private credentials are stored in this file.
 * 2. Lock-screen OS notifications strictly scrub currency symbols, exact rupee
 *    balances, card/account digits, OTPs, and UPI handles before display.
 * 3. Implements the Firebase Web Messaging wire contract (`FCM_MSG`, `push-received`,
 *    `notification-clicked`) so foreground tabs receive `onMessage` events while
 *    background/closed tabs display deduplicated privacy-safe OS alerts.
 */

const FCM_MSG_KEY = "FCM_MSG";
const DEFAULT_SAFE_TITLE = "FinGuard AI · Financial Alert";
const DEFAULT_SAFE_BODY =
  "You have a new financial update ready for review in FinGuard AI.";
const DEFAULT_ICON = "/finguard-logo.png";

/**
 * Strips any accidental sensitive financial values from OS lock-screen text.
 */
function scrubForLockScreen(rawText, fallbackText) {
  if (typeof rawText !== "string" || !rawText.trim()) {
    return fallbackText;
  }
  const cleaned = rawText
    // Strip ₹ / INR / Rs. amounts
    .replace(/(?:₹|INR|Rs\.?)\s*[\d,]+(?:\.\d{1,2})?/gi, "[amount hidden]")
    // Strip 4+ consecutive digits (account endings, OTPs, card endings, large numbers)
    .replace(/\b\d{4,}\b/g, "••••")
    // Strip UPI handles / emails
    .replace(/[A-Za-z0-9._-]+@[A-Za-z0-9.-]+/g, "[handle hidden]")
    .trim();

  return cleaned || fallbackText;
}

function sanitizeSameOriginPath(candidatePath) {
  if (typeof candidatePath !== "string" || !candidatePath.trim()) {
    return "/dashboard";
  }
  try {
    const resolved = new URL(candidatePath, self.location.origin);
    if (resolved.origin !== self.location.origin) {
      return "/dashboard";
    }
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return "/dashboard";
  }
}

async function getWindowClients() {
  return self.clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });
}

function hasVisibleAppWindow(clientList) {
  return clientList.some(
    (client) =>
      client.visibilityState === "visible" &&
      typeof client.url === "string" &&
      !client.url.startsWith("chrome-extension://")
  );
}

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  event.waitUntil(
    (async () => {
      if (!event.data) return;

      let payload = null;
      try {
        payload = event.data.json();
      } catch {
        return;
      }
      if (!payload || typeof payload !== "object") return;

      const clientList = await getWindowClients();

      // Foreground tab open: forward directly to Firebase `onMessage` & FinGuard UI listener
      if (hasVisibleAppWindow(clientList)) {
        const foregroundMsg = {
          ...payload,
          isFirebaseMessaging: true,
          messageType: "push-received",
        };
        for (const client of clientList) {
          client.postMessage(foregroundMsg);
        }
        return;
      }

      // Background / locked screen: display privacy-safe OS notification with tag deduplication
      const data = payload.data || {};
      const notification = payload.notification || {};

      const safeTitle = scrubForLockScreen(
        data.lockScreenTitle || notification.title,
        DEFAULT_SAFE_TITLE
      );
      const safeBody = scrubForLockScreen(
        data.lockScreenBody || notification.body,
        DEFAULT_SAFE_BODY
      );
      const dedupeTag =
        typeof data.dedupeKey === "string" && data.dedupeKey.trim()
          ? `finguard:${data.dedupeKey.trim()}`
          : `finguard:${payload.fcmMessageId || Date.now()}`;

      const targetPath = sanitizeSameOriginPath(
        data.actionHref || payload?.fcmOptions?.link || "/dashboard"
      );

      await self.registration.showNotification(safeTitle, {
        body: safeBody,
        icon: notification.icon || DEFAULT_ICON,
        badge: DEFAULT_ICON,
        tag: dedupeTag,
        renotify: false,
        requireInteraction: data.severity === "critical",
        data: {
          [FCM_MSG_KEY]: payload,
          actionHref: targetPath,
          dedupeKey: dedupeTag,
        },
      });
    })()
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const notifData = event.notification.data || {};
  const targetPath = sanitizeSameOriginPath(notifData.actionHref || "/dashboard");
  const internalPayload = notifData[FCM_MSG_KEY] || null;

  event.waitUntil(
    (async () => {
      const targetUrl = new URL(targetPath, self.location.origin).href;
      const clientList = await getWindowClients();

      let targetClient = null;
      for (const client of clientList) {
        try {
          const clientUrl = new URL(client.url);
          if (clientUrl.origin === self.location.origin) {
            targetClient = client;
            break;
          }
        } catch {
          // ignore malformed client url
        }
      }

      if (targetClient) {
        if ("navigate" in targetClient && targetClient.url !== targetUrl) {
          try {
            await targetClient.navigate(targetUrl);
          } catch {
            // ignore navigation race
          }
        }
        await targetClient.focus();
      } else {
        targetClient = await self.clients.openWindow(targetUrl);
      }

      if (targetClient && internalPayload) {
        targetClient.postMessage({
          ...internalPayload,
          isFirebaseMessaging: true,
          messageType: "notification-clicked",
        });
      }
    })()
  );
});

/**
 * Supports explicit user-triggered local Service Worker preview (e.g. when testing
 * OS notification formatting in Demo mode or before cross-project IAM is granted).
 */
self.addEventListener("message", (event) => {
  const msg = event.data;
  if (!msg || msg.type !== "FINGUARD_SHOW_PRIVACY_SAFE_SW_NOTIFICATION") {
    return;
  }

  const safeTitle = scrubForLockScreen(msg.lockScreenTitle, DEFAULT_SAFE_TITLE);
  const safeBody = scrubForLockScreen(msg.lockScreenBody, DEFAULT_SAFE_BODY);
  const dedupeTag =
    typeof msg.dedupeKey === "string" && msg.dedupeKey.trim()
      ? `finguard:${msg.dedupeKey.trim()}`
      : `finguard:local-${Date.now()}`;
  const targetPath = sanitizeSameOriginPath(msg.actionHref || "/dashboard");

  event.waitUntil(
    self.registration.showNotification(safeTitle, {
      body: safeBody,
      icon: DEFAULT_ICON,
      badge: DEFAULT_ICON,
      tag: dedupeTag,
      renotify: false,
      data: {
        actionHref: targetPath,
        dedupeKey: dedupeTag,
      },
    })
  );
});
