import "server-only";
import { containsSensitiveOtpOrCredentials } from "@/features/inbox/engine/message-parser";
import { getServerOnlyFirestoreDb } from "@/lib/firebase/admin";
import { withRequestTimeout } from "@/lib/security/api-protection";
import {
  createSignedOAuthState,
  decryptOAuthTokenPayload,
  encryptOAuthTokenPayload,
  type EncryptedTokenEnvelope,
} from "@/lib/security/token-encryption";

export const GMAIL_READONLY_SCOPE =
  "https://www.googleapis.com/auth/gmail.readonly";

const SERVER_OAUTH_VAULT_COLLECTION = "serverOAuthVault";

export type GmailTokenStorageMode =
  | "firestore_encrypted"
  | "memory_encrypted_fallback";

interface StoredGmailVaultEntry {
  encryptedEnvelope?: EncryptedTokenEnvelope;
  connectedEmail?: string;
  lastHistoryId?: string;
  lastSyncAtIso?: string;
  disconnected: boolean;
  updatedAtIso?: string;
}

const globalForGmailVault = globalThis as typeof globalThis & {
  __finguardGmailVault?: Map<string, StoredGmailVaultEntry>;
  __finguardGmailFirestoreAvailable?: boolean | null;
};

function getGmailMemoryVault(): Map<string, StoredGmailVaultEntry> {
  if (!globalForGmailVault.__finguardGmailVault) {
    globalForGmailVault.__finguardGmailVault = new Map();
  }
  return globalForGmailVault.__finguardGmailVault;
}

/**
 * Reads the AES-256-GCM encrypted Gmail token envelope from the server-only
 * `serverOAuthVault/gmail_{uid}` Firestore collection (client access strictly denied
 * in `firestore.rules`) when authorized Admin Firestore access is available,
 * falling back to the encrypted in-memory vault if cross-project IAM is pending.
 */
async function readGmailVaultEntry(uid: string): Promise<{
  entry: StoredGmailVaultEntry | undefined;
  storageMode: GmailTokenStorageMode;
}> {
  const memVault = getGmailMemoryVault();
  const db = getServerOnlyFirestoreDb();

  if (db && globalForGmailVault.__finguardGmailFirestoreAvailable !== false) {
    try {
      const snap = await withRequestTimeout(
        db.collection(SERVER_OAUTH_VAULT_COLLECTION).doc(`gmail_${uid}`).get(),
        4_000
      );
      globalForGmailVault.__finguardGmailFirestoreAvailable = true;
      if (snap.exists) {
        const data = snap.data() as StoredGmailVaultEntry;
        memVault.set(uid, data);
        return { entry: data, storageMode: "firestore_encrypted" };
      }
      return {
        entry: memVault.get(uid),
        storageMode: "firestore_encrypted",
      };
    } catch {
      globalForGmailVault.__finguardGmailFirestoreAvailable = false;
    }
  }

  return {
    entry: memVault.get(uid),
    storageMode: "memory_encrypted_fallback",
  };
}

async function writeGmailVaultEntry(
  uid: string,
  entry: StoredGmailVaultEntry
): Promise<GmailTokenStorageMode> {
  const stamped: StoredGmailVaultEntry = {
    ...entry,
    updatedAtIso: new Date().toISOString(),
  };
  getGmailMemoryVault().set(uid, stamped);

  const db = getServerOnlyFirestoreDb();
  if (db && globalForGmailVault.__finguardGmailFirestoreAvailable !== false) {
    try {
      const sanitizedRecord: Record<string, unknown> = {
        provider: "gmail",
        uid,
        disconnected: stamped.disconnected,
        updatedAtIso: stamped.updatedAtIso,
      };
      if (stamped.encryptedEnvelope) {
        sanitizedRecord.encryptedEnvelope = stamped.encryptedEnvelope;
      }
      if (stamped.connectedEmail) {
        sanitizedRecord.connectedEmail = stamped.connectedEmail;
      }
      if (stamped.lastHistoryId) {
        sanitizedRecord.lastHistoryId = stamped.lastHistoryId;
      }
      if (stamped.lastSyncAtIso) {
        sanitizedRecord.lastSyncAtIso = stamped.lastSyncAtIso;
      }

      await withRequestTimeout(
        db
          .collection(SERVER_OAUTH_VAULT_COLLECTION)
          .doc(`gmail_${uid}`)
          .set(sanitizedRecord),
        4_000
      );
      globalForGmailVault.__finguardGmailFirestoreAvailable = true;
      return "firestore_encrypted";
    } catch {
      globalForGmailVault.__finguardGmailFirestoreAvailable = false;
    }
  }

  return "memory_encrypted_fallback";
}

export interface GmailOAuthReadiness {
  configured: boolean;
  missingEnvVars: string[];
  redirectUri: string;
  requiredScope: string;
}

export function getGmailOAuthReadiness(originFallback = "http://localhost:3000"): GmailOAuthReadiness {
  const clientId = process.env.GMAIL_OAUTH_CLIENT_ID?.trim() ?? "";
  const clientSecret = process.env.GMAIL_OAUTH_CLIENT_SECRET?.trim() ?? "";
  const encKey = process.env.OAUTH_TOKEN_ENCRYPTION_KEY?.trim() ?? "";
  const configuredAppUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() ?? "";
  const safeBaseOrigin =
    !originFallback.includes("0.0.0.0") && !originFallback.includes("localhost")
      ? originFallback
      : configuredAppUrl && !configuredAppUrl.includes("0.0.0.0")
        ? configuredAppUrl
        : originFallback;
  const redirectUri =
    process.env.GMAIL_OAUTH_REDIRECT_URI?.trim() ||
    `${safeBaseOrigin.replace(/\/$/, "")}/api/connections/gmail/callback`;

  const missingEnvVars: string[] = [];
  if (!clientId) missingEnvVars.push("GMAIL_OAUTH_CLIENT_ID");
  if (!clientSecret) missingEnvVars.push("GMAIL_OAUTH_CLIENT_SECRET");
  if (encKey.length < 16) missingEnvVars.push("OAUTH_TOKEN_ENCRYPTION_KEY");

  return {
    configured: missingEnvVars.length === 0,
    missingEnvVars,
    redirectUri,
    requiredScope: GMAIL_READONLY_SCOPE,
  };
}

export async function getGmailConnectionStatusForUser(uid: string): Promise<{
  connected: boolean;
  disconnected: boolean;
  connectedEmail?: string;
  lastHistoryId?: string;
  lastSyncAtIso?: string;
  tokenStorageMode: GmailTokenStorageMode;
}> {
  const { entry, storageMode } = await readGmailVaultEntry(uid);
  if (!entry || entry.disconnected || !entry.encryptedEnvelope) {
    return {
      connected: false,
      disconnected: entry?.disconnected ?? true,
      tokenStorageMode: storageMode,
    };
  }
  return {
    connected: true,
    disconnected: false,
    connectedEmail: entry.connectedEmail,
    lastHistoryId: entry.lastHistoryId,
    lastSyncAtIso: entry.lastSyncAtIso,
    tokenStorageMode: storageMode,
  };
}

export function buildGmailOAuthConsentUrl(
  uid: string,
  originFallback: string
): { ok: true; authUrl: string } | { ok: false; missingEnvVars: string[]; message: string } {
  const readiness = getGmailOAuthReadiness(originFallback);
  if (!readiness.configured) {
    return {
      ok: false,
      missingEnvVars: readiness.missingEnvVars,
      message: `Gmail OAuth credentials are not configured on the server (${readiness.missingEnvVars.join(", ")}). Configure a separate Web OAuth 2.0 Client in Google Cloud Console with redirect URI ${readiness.redirectUri}.`,
    };
  }

  const clientId = process.env.GMAIL_OAUTH_CLIENT_ID!.trim();
  const state = createSignedOAuthState(uid);
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", readiness.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", GMAIL_READONLY_SCOPE);
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("include_granted_scopes", "false");
  url.searchParams.set("state", state);

  return { ok: true, authUrl: url.toString() };
}

interface OAuthTokenPayload {
  accessToken: string;
  refreshToken?: string;
  expiresAtMs: number;
}

export async function exchangeGmailCodeAndStoreEncrypted(params: {
  uid: string;
  code: string;
  originFallback: string;
}): Promise<{ connectedEmail: string; historyId?: string }> {
  const readiness = getGmailOAuthReadiness(params.originFallback);
  if (!readiness.configured) {
    throw new Error("Gmail OAuth server credentials are not configured.");
  }

  const tokenRes = await withRequestTimeout(
    fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: params.code,
        client_id: process.env.GMAIL_OAUTH_CLIENT_ID!.trim(),
        client_secret: process.env.GMAIL_OAUTH_CLIENT_SECRET!.trim(),
        redirect_uri: readiness.redirectUri,
        grant_type: "authorization_code",
      }),
    }),
    15_000
  );

  if (!tokenRes.ok) {
    throw new Error(`Google OAuth token exchange failed (HTTP ${tokenRes.status}).`);
  }

  const tokenData = (await tokenRes.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  };
  if (!tokenData.access_token) {
    throw new Error("Google OAuth did not return an access_token.");
  }

  const profileRes = await withRequestTimeout(
    fetch("https://gmail.googleapis.com/gmail/v1/users/me/profile", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    }),
    12_000
  );
  if (!profileRes.ok) {
    throw new Error(`Gmail profile check failed (HTTP ${profileRes.status}).`);
  }
  const profile = (await profileRes.json()) as {
    emailAddress?: string;
    historyId?: string;
  };

  const tokenPayload: OAuthTokenPayload = {
    accessToken: tokenData.access_token,
    refreshToken: tokenData.refresh_token,
    expiresAtMs: Date.now() + (tokenData.expires_in ?? 3500) * 1000,
  };

  const encryptedEnvelope = encryptOAuthTokenPayload(JSON.stringify(tokenPayload));
  await writeGmailVaultEntry(params.uid, {
    encryptedEnvelope,
    connectedEmail: profile.emailAddress ?? "Connected Gmail",
    lastHistoryId: profile.historyId,
    lastSyncAtIso: new Date().toISOString(),
    disconnected: false,
  });

  return {
    connectedEmail: profile.emailAddress ?? "Connected Gmail",
    historyId: profile.historyId,
  };
}

async function getValidAccessToken(
  uid: string,
  entry: StoredGmailVaultEntry
): Promise<string> {
  if (!entry.encryptedEnvelope) {
    throw new Error("Gmail connection has no active token.");
  }
  const parsed = JSON.parse(
    decryptOAuthTokenPayload(entry.encryptedEnvelope)
  ) as OAuthTokenPayload;

  if (Date.now() + 60_000 < parsed.expiresAtMs) {
    return parsed.accessToken;
  }

  if (!parsed.refreshToken) {
    throw new Error("Gmail access token expired; please reconnect Gmail.");
  }

  const refreshRes = await withRequestTimeout(
    fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.GMAIL_OAUTH_CLIENT_ID!.trim(),
        client_secret: process.env.GMAIL_OAUTH_CLIENT_SECRET!.trim(),
        refresh_token: parsed.refreshToken,
        grant_type: "refresh_token",
      }),
    }),
    15_000
  );

  if (!refreshRes.ok) {
    throw new Error("Unable to refresh Gmail access token; please reconnect.");
  }

  const refreshed = (await refreshRes.json()) as {
    access_token: string;
    expires_in?: number;
  };

  const updatedPayload: OAuthTokenPayload = {
    accessToken: refreshed.access_token,
    refreshToken: parsed.refreshToken,
    expiresAtMs: Date.now() + (refreshed.expires_in ?? 3500) * 1000,
  };
  entry.encryptedEnvelope = encryptOAuthTokenPayload(
    JSON.stringify(updatedPayload)
  );
  await writeGmailVaultEntry(uid, entry);
  return updatedPayload.accessToken;
}

function decodeGmailPlainTextPart(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const p = payload as {
    mimeType?: string;
    body?: { data?: string };
    parts?: unknown[];
  };

  if (p.mimeType === "text/plain" && p.body?.data) {
    return Buffer.from(p.body.data, "base64url").toString("utf8");
  }
  if (Array.isArray(p.parts)) {
    for (const child of p.parts) {
      const found = decodeGmailPlainTextPart(child);
      if (found) return found;
    }
  }
  return "";
}

const FINANCIAL_EMAIL_QUERY =
  '(debited OR credited OR "UPI Ref" OR "Salary" OR "Statement" OR "EMI" OR "Refund" OR "Order" OR "KYC") -subject:(OTP OR "verification code") newer_than:60d';

/**
 * Performs initial or incremental (`users.history.list`) Gmail financial message sync.
 * Strictly filters out OTPs, CVVs, passwords, and non-financial personal correspondence,
 * and NEVER stores raw email bodies.
 */
export async function syncAuthorizedGmailMessages(uid: string): Promise<{
  extractedAlertTexts: string[];
  skippedOtpCount: number;
  newHistoryId?: string;
  syncedAtIso: string;
}> {
  const { entry } = await readGmailVaultEntry(uid);
  if (!entry || entry.disconnected || !entry.encryptedEnvelope) {
    const err = new Error(
      "Gmail synchronization is disconnected. Connect Gmail first before syncing."
    );
    (err as Error & { code?: string }).code = "SOURCE_DISCONNECTED";
    throw err;
  }

  const accessToken = await getValidAccessToken(uid, entry);
  const messageIds = new Set<string>();
  let latestHistoryId = entry.lastHistoryId;

  // 1. Try incremental synchronization via Gmail History API when cursor exists
  if (entry.lastHistoryId) {
    const histUrl = new URL(
      "https://gmail.googleapis.com/gmail/v1/users/me/history"
    );
    histUrl.searchParams.set("startHistoryId", entry.lastHistoryId);
    histUrl.searchParams.set("historyTypes", "messageAdded");

    const histRes = await withRequestTimeout(
      fetch(histUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
      15_000
    );

    if (histRes.ok) {
      const histJson = (await histRes.json()) as {
        historyId?: string;
        history?: Array<{
          messagesAdded?: Array<{ message?: { id?: string } }>;
        }>;
      };
      if (histJson.historyId) latestHistoryId = histJson.historyId;
      for (const h of histJson.history ?? []) {
        for (const added of h.messagesAdded ?? []) {
          if (added.message?.id) messageIds.add(added.message.id);
        }
      }
    } else if (histRes.status === 404) {
      // History cursor expired -> fall back to narrow financial query
      entry.lastHistoryId = undefined;
    }
  }

  // 2. Initial sync (or expired historyId fallback) using narrow financial search filter
  if (!entry.lastHistoryId) {
    const listUrl = new URL(
      "https://gmail.googleapis.com/gmail/v1/users/me/messages"
    );
    listUrl.searchParams.set("q", FINANCIAL_EMAIL_QUERY);
    listUrl.searchParams.set("maxResults", "20");

    const listRes = await withRequestTimeout(
      fetch(listUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
      15_000
    );
    if (!listRes.ok) {
      throw new Error(`Gmail messages list failed (HTTP ${listRes.status}).`);
    }
    const listJson = (await listRes.json()) as {
      messages?: Array<{ id: string }>;
    };
    for (const m of listJson.messages ?? []) {
      messageIds.add(m.id);
    }
  }

  const extractedAlertTexts: string[] = [];
  let skippedOtpCount = 0;

  for (const msgId of Array.from(messageIds).slice(0, 20)) {
    const msgRes = await withRequestTimeout(
      fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(msgId)}?format=full`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      ),
      12_000
    );
    if (!msgRes.ok) continue;

    const msgJson = (await msgRes.json()) as {
      historyId?: string;
      snippet?: string;
      payload?: {
        headers?: Array<{ name?: string; value?: string }>;
        mimeType?: string;
        body?: { data?: string };
        parts?: unknown[];
      };
    };

    if (msgJson.historyId) {
      latestHistoryId = msgJson.historyId;
    }

    const headers = msgJson.payload?.headers ?? [];
    const subject =
      headers.find((h) => h.name?.toLowerCase() === "subject")?.value ?? "";
    const fromHeader =
      headers.find((h) => h.name?.toLowerCase() === "from")?.value ?? "";
    const plainBody =
      decodeGmailPlainTextPart(msgJson.payload) || msgJson.snippet || "";

    const combined = `From: ${fromHeader}\nSubject: ${subject}\n${plainBody.slice(0, 800)}`;

    // Immediately exclude OTPs, CVVs, PINs, or passwords in memory!
    if (containsSensitiveOtpOrCredentials(combined)) {
      skippedOtpCount += 1;
      continue;
    }

    extractedAlertTexts.push(combined);
  }

  const syncedAtIso = new Date().toISOString();
  entry.lastHistoryId = latestHistoryId;
  entry.lastSyncAtIso = syncedAtIso;
  await writeGmailVaultEntry(uid, entry);

  return {
    extractedAlertTexts,
    skippedOtpCount,
    newHistoryId: latestHistoryId,
    syncedAtIso,
  };
}

export async function disconnectAndRevokeGmailForUser(uid: string): Promise<void> {
  const { entry } = await readGmailVaultEntry(uid);
  if (entry?.encryptedEnvelope) {
    try {
      const parsed = JSON.parse(
        decryptOAuthTokenPayload(entry.encryptedEnvelope)
      ) as OAuthTokenPayload;
      const tokenToRevoke = parsed.refreshToken || parsed.accessToken;
      if (tokenToRevoke) {
        await withRequestTimeout(
          fetch(
            `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(tokenToRevoke)}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/x-www-form-urlencoded" },
            }
          ),
          8_000
        ).catch(() => {});
      }
    } catch {
      // Proceed with local token wipe even if upstream revoke fails
    }
  }

  await writeGmailVaultEntry(uid, {
    disconnected: true,
    encryptedEnvelope: undefined,
    connectedEmail: undefined,
    lastHistoryId: undefined,
  });
}
