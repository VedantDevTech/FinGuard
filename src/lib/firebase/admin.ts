import "server-only";

import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
  type App,
  type Credential,
} from "firebase-admin/app";
import { getAuth, type Auth, type DecodedIdToken } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { getMessaging, type Messaging } from "firebase-admin/messaging";

if (typeof window !== "undefined") {
  throw new Error(
    "Security violation: src/lib/firebase/admin.ts cannot be imported in client code."
  );
}

/**
 * Dedicated named Firebase Admin app so cross-project Cloud Run deployments
 * (e.g. Cloud Run in `geminisprints26pnq-4906`, Firebase in `finguard-c7d39`)
 * never collide with default GCP host-project credentials or Next.js HMR reloads.
 */
export const FINGUARD_ADMIN_APP_NAME = "finguard-firebase-admin";
export const FINGUARD_TOKEN_VERIFIER_APP_NAME = "finguard-firebase-token-verifier";
export const FINGUARD_FCM_APP_NAME = "finguard-firebase-fcm-v1";
export const FINGUARD_VAULT_DB_APP_NAME = "finguard-firebase-vault-db";

export type FirebaseAdminAuthMode =
  | "service_account_json"
  | "service_account_env"
  | "cross_project_adc"
  | "unconfigured"
  | "invalid_configuration";

export interface FirebaseAdminStatus {
  configured: boolean;
  mode: FirebaseAdminAuthMode;
  projectId: string | null;
  reason?: string;
}

interface ParsedServiceAccountFields {
  projectId?: string;
  clientEmail: string;
  privateKey: string;
}

function normalizePrivateKey(rawKey: string): string {
  const unquoted = rawKey.trim().replace(/^["']|["']$/g, "");
  return unquoted.replace(/\\n/g, "\n");
}

/**
 * Resolves the explicit Firebase project ID (`finguard-c7d39`).
 * Intentionally does NOT fall back to `GOOGLE_CLOUD_PROJECT` or `GCLOUD_PROJECT`,
 * because on Cloud Run those point to the Cloud Run host project (`geminisprints26pnq-4906`)
 * rather than the Firebase project.
 */
export function resolveExplicitFirebaseProjectId(
  env: NodeJS.ProcessEnv = process.env
): string | null {
  const explicit =
    env.FIREBASE_PROJECT_ID?.trim() ||
    env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  return explicit || null;
}

function parseServiceAccountJsonEnv(
  rawValue: string
): ParsedServiceAccountFields | null {
  const trimmed = rawValue.trim();
  if (!trimmed) return null;

  const jsonText = trimmed.startsWith("{")
    ? trimmed
    : Buffer.from(trimmed, "base64").toString("utf8");

  const parsed = JSON.parse(jsonText) as Record<string, unknown>;
  const clientEmail =
    typeof parsed.client_email === "string" ? parsed.client_email.trim() : "";
  const rawPrivateKey =
    typeof parsed.private_key === "string" ? parsed.private_key : "";
  const projectId =
    typeof parsed.project_id === "string"
      ? parsed.project_id.trim()
      : undefined;

  if (!clientEmail || !rawPrivateKey) {
    throw new Error(
      "FIREBASE_SERVICE_ACCOUNT_JSON is missing client_email or private_key."
    );
  }

  return {
    projectId,
    clientEmail,
    privateKey: normalizePrivateKey(rawPrivateKey),
  };
}

/**
 * Inspects server environment variables to determine cross-project Firebase Admin
 * readiness without initializing or logging any sensitive values.
 */
export function getFirebaseAdminStatus(
  env: NodeJS.ProcessEnv = process.env
): FirebaseAdminStatus {
  const explicitProjectId = resolveExplicitFirebaseProjectId(env);

  const rawJson = env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    try {
      const parsed = parseServiceAccountJsonEnv(rawJson);
      const resolvedProject = explicitProjectId || parsed?.projectId || null;
      if (!resolvedProject) {
        return {
          configured: false,
          mode: "invalid_configuration",
          projectId: null,
          reason:
            "FIREBASE_PROJECT_ID must be set alongside FIREBASE_SERVICE_ACCOUNT_JSON.",
        };
      }
      return {
        configured: true,
        mode: "service_account_json",
        projectId: resolvedProject,
      };
    } catch {
      // Never include raw secret input in error messages
      return {
        configured: false,
        mode: "invalid_configuration",
        projectId: explicitProjectId,
        reason:
          "FIREBASE_SERVICE_ACCOUNT_JSON could not be parsed as valid service-account JSON or base64 JSON.",
      };
    }
  }

  const clientEmail = env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = env.FIREBASE_PRIVATE_KEY?.trim();
  if (clientEmail || privateKey) {
    if (!explicitProjectId || !clientEmail || !privateKey) {
      return {
        configured: false,
        mode: "invalid_configuration",
        projectId: explicitProjectId,
        reason:
          "FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY are all required when using split service-account variables.",
      };
    }
    return {
      configured: true,
      mode: "service_account_env",
      projectId: explicitProjectId,
    };
  }

  const useAdc = env.FIREBASE_USE_ADC?.trim().toLowerCase() === "true";
  if (useAdc) {
    if (!explicitProjectId) {
      return {
        configured: false,
        mode: "invalid_configuration",
        projectId: null,
        reason:
          "FIREBASE_PROJECT_ID must be explicitly configured when FIREBASE_USE_ADC=true in a cross-project Cloud Run setup.",
      };
    }
    return {
      configured: true,
      mode: "cross_project_adc",
      projectId: explicitProjectId,
    };
  }

  return {
    configured: false,
    mode: "unconfigured",
    projectId: explicitProjectId,
    reason:
      "Firebase Admin credentials are not configured yet. Provide FIREBASE_SERVICE_ACCOUNT_JSON, FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY, or cross-project IAM with FIREBASE_USE_ADC=true.",
  };
}

function buildAdminCredential(
  status: FirebaseAdminStatus,
  env: NodeJS.ProcessEnv
): Credential {
  if (status.mode === "service_account_json" && status.projectId) {
    const parsed = parseServiceAccountJsonEnv(
      env.FIREBASE_SERVICE_ACCOUNT_JSON ?? ""
    );
    if (!parsed) {
      throw new Error("Invalid FIREBASE_SERVICE_ACCOUNT_JSON configuration.");
    }
    return cert({
      projectId: status.projectId,
      clientEmail: parsed.clientEmail,
      privateKey: parsed.privateKey,
    });
  }

  if (status.mode === "service_account_env" && status.projectId) {
    return cert({
      projectId: status.projectId,
      clientEmail: (env.FIREBASE_CLIENT_EMAIL ?? "").trim(),
      privateKey: normalizePrivateKey(env.FIREBASE_PRIVATE_KEY ?? ""),
    });
  }

  if (status.mode === "cross_project_adc") {
    return applicationDefault();
  }

  throw new Error(
    status.reason ?? "Firebase Admin SDK is not configured."
  );
}

/**
 * Returns the HMR-safe named Firebase Admin `App` targeting `FIREBASE_PROJECT_ID`
 * (`finguard-c7d39`), or `null` if server credentials have not been supplied yet.
 */
export function getFirebaseAdminApp(): App | null {
  const existing = getApps().find((a) => a.name === FINGUARD_ADMIN_APP_NAME);
  if (existing) {
    return existing;
  }

  const status = getFirebaseAdminStatus();
  if (!status.configured || !status.projectId) {
    return null;
  }

  const storageBucket =
    process.env.FIREBASE_STORAGE_BUCKET?.trim() ||
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim() ||
    undefined;

  const credential = buildAdminCredential(status, process.env);

  return initializeApp(
    {
      credential,
      projectId: status.projectId,
      storageBucket,
    },
    FINGUARD_ADMIN_APP_NAME
  );
}

export function getFirebaseAdminAuth(): Auth | null {
  const app = getFirebaseAdminApp();
  return app ? getAuth(app) : null;
}

export function getFirebaseAdminDb(): Firestore | null {
  const app = getFirebaseAdminApp();
  return app ? getFirestore(app) : null;
}

/**
 * Returns a server-only Firestore instance targeting the explicit Firebase project (`finguard-c7d39`)
 * for persistent encrypted server secret storage (`serverOAuthVault/{uid}`).
 * Supports explicit Admin credentials or Cloud Run Application Default Credentials (`K_SERVICE`),
 * allowing callers to fall back gracefully if cross-project `roles/datastore.user` IAM is pending.
 */
export function getServerOnlyFirestoreDb(): Firestore | null {
  const explicitDb = getFirebaseAdminDb();
  if (explicitDb) return explicitDb;

  const explicitProjectId = resolveExplicitFirebaseProjectId();
  if (!explicitProjectId) return null;

  const canAttemptAdc = Boolean(
    process.env.K_SERVICE?.trim() ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim() ||
      process.env.FIREBASE_USE_ADC?.trim().toLowerCase() === "true"
  );
  if (!canAttemptAdc) return null;

  let vaultApp = getApps().find((a) => a.name === FINGUARD_VAULT_DB_APP_NAME);
  if (!vaultApp) {
    vaultApp = initializeApp(
      {
        credential: applicationDefault(),
        projectId: explicitProjectId,
      },
      FINGUARD_VAULT_DB_APP_NAME
    );
  }
  return getFirestore(vaultApp);
}

/**
 * Returns a Firebase Admin Messaging instance configured for FCM HTTP v1
 * targeting the explicit Firebase project (`finguard-c7d39`).
 *
 * Supports:
 * 1. Explicit service account credentials (`FIREBASE_SERVICE_ACCOUNT_JSON` / `FIREBASE_CLIENT_EMAIL`)
 * 2. Cross-project Application Default Credentials (`FIREBASE_USE_ADC=true`, Cloud Run `K_SERVICE`,
 *    or `GOOGLE_APPLICATION_CREDENTIALS`) pinned to `FIREBASE_PROJECT_ID` (`finguard-c7d39`).
 */
export function getFirebaseAdminMessaging(): {
  messaging: Messaging | null;
  projectId: string | null;
  credentialSource:
    | "admin_service_account"
    | "cross_project_adc"
    | "unconfigured";
} {
  const explicitProjectId = resolveExplicitFirebaseProjectId();
  if (!explicitProjectId) {
    return {
      messaging: null,
      projectId: null,
      credentialSource: "unconfigured",
    };
  }

  const fullApp = getFirebaseAdminApp();
  if (fullApp) {
    const adminStatus = getFirebaseAdminStatus();
    return {
      messaging: getMessaging(fullApp),
      projectId: explicitProjectId,
      credentialSource:
        adminStatus.mode === "cross_project_adc"
          ? "cross_project_adc"
          : "admin_service_account",
    };
  }

  // On Cloud Run (`K_SERVICE`) or when ADC is available, initialize dedicated FCM HTTP v1 app
  // with explicit `projectId: finguard-c7d39` without altering `verifyFirebaseIdToken` behavior.
  const canAttemptAdc = Boolean(
    process.env.K_SERVICE?.trim() ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim() ||
      process.env.FIREBASE_FCM_USE_ADC?.trim().toLowerCase() === "true"
  );

  if (!canAttemptAdc) {
    return {
      messaging: null,
      projectId: explicitProjectId,
      credentialSource: "unconfigured",
    };
  }

  let fcmApp = getApps().find((a) => a.name === FINGUARD_FCM_APP_NAME);
  if (!fcmApp) {
    fcmApp = initializeApp(
      {
        credential: applicationDefault(),
        projectId: explicitProjectId,
      },
      FINGUARD_FCM_APP_NAME
    );
  }

  return {
    messaging: getMessaging(fcmApp),
    projectId: explicitProjectId,
    credentialSource: "cross_project_adc",
  };
}

/**
 * Verifies a client Firebase ID token cryptographically against the explicit
 * Firebase project (`finguard-c7d39`), never trusting a client-supplied UID.
 *
 * Uses full revocation checking when Admin IAM/service-account credentials are
 * configured, and falls back to Google public-certificate RS256 verification
 * pinned to `FIREBASE_PROJECT_ID` when running cross-project without IAM keys.
 */
export async function verifyFirebaseIdToken(
  idToken: string
): Promise<DecodedIdToken | null> {
  const cleanToken = idToken.trim();
  if (!cleanToken) {
    return null;
  }

  const explicitProjectId = resolveExplicitFirebaseProjectId();
  if (!explicitProjectId) {
    throw new Error(
      "FIREBASE_PROJECT_ID must be explicitly set to verify Firebase ID tokens."
    );
  }

  const fullAdminAuth = getFirebaseAdminAuth();
  if (fullAdminAuth) {
    try {
      const decoded = await fullAdminAuth.verifyIdToken(cleanToken, true);
      if (decoded.aud !== explicitProjectId) {
        throw new Error("Firebase ID token audience mismatch.");
      }
      return decoded;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      // If cross-project ADC lacks `firebaseauth.users.get` for revocation lookup,
      // fall through to public JWKS RS256 verification rather than failing valid tokens.
      if (
        !msg.includes("PERMISSION_DENIED") &&
        !msg.includes("insufficient-permission")
      ) {
        throw err;
      }
    }
  }

  // Public JWKS RS256 verification pinned explicitly to FIREBASE_PROJECT_ID
  let verifierApp = getApps().find(
    (a) => a.name === FINGUARD_TOKEN_VERIFIER_APP_NAME
  );
  if (!verifierApp) {
    verifierApp = initializeApp(
      { projectId: explicitProjectId },
      FINGUARD_TOKEN_VERIFIER_APP_NAME
    );
  }

  const decoded = await getAuth(verifierApp).verifyIdToken(cleanToken, false);
  if (decoded.aud !== explicitProjectId) {
    throw new Error("Firebase ID token audience mismatch.");
  }
  return decoded;
}
