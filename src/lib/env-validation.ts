import "server-only";
import { getFirebaseAdminStatus, resolveExplicitFirebaseProjectId } from "./firebase/admin";
import { getMissingFirebaseClientKeys } from "./firebase/client";

export interface EnvironmentValidationReport {
  valid: boolean;
  configuredKeys: string[];
  missingRequiredKeys: string[];
  missingOptionalServerKeys: string[];
  crossProjectSeparationActive: boolean;
  firebaseAdminMode: string;
}

const REQUIRED_ENV_KEYS = [
  "NEXT_PUBLIC_FIREBASE_API_KEY",
  "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN",
  "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
  "NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET",
  "NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID",
  "NEXT_PUBLIC_FIREBASE_APP_ID",
  "FIREBASE_PROJECT_ID",
  "GEMINI_API_KEY",
  "GEMINI_MODEL",
  "GOOGLE_CLOUD_PROJECT",
  "GOOGLE_CLOUD_REGION",
  "NEXT_PUBLIC_APP_NAME",
  "NEXT_PUBLIC_APP_URL",
] as const;

const OPTIONAL_SERVER_ADMIN_KEYS = [
  "FIREBASE_SERVICE_ACCOUNT_JSON",
  "FIREBASE_CLIENT_EMAIL",
  "FIREBASE_PRIVATE_KEY",
] as const;

/**
 * Validates FinGuard AI environment configuration without ever reading, returning,
 * or logging raw secret values. Reports only variable names and readiness flags.
 */
export function validateFinGuardEnvironment(
  env: NodeJS.ProcessEnv = process.env
): EnvironmentValidationReport {
  const configuredKeys: string[] = [];
  const missingRequiredKeys: string[] = [];

  for (const key of REQUIRED_ENV_KEYS) {
    const hasValue = Boolean(env[key]?.trim());
    if (hasValue) {
      configuredKeys.push(key);
    } else {
      missingRequiredKeys.push(key);
    }
  }

  // Cross-check client Firebase keys helper
  for (const missingClient of getMissingFirebaseClientKeys()) {
    if (
      env === process.env &&
      !missingRequiredKeys.includes(missingClient)
    ) {
      missingRequiredKeys.push(missingClient);
    }
  }

  const adminStatus = getFirebaseAdminStatus(env);
  const missingOptionalServerKeys: string[] = [];
  if (!adminStatus.configured) {
    for (const optKey of OPTIONAL_SERVER_ADMIN_KEYS) {
      if (!env[optKey]?.trim()) {
        missingOptionalServerKeys.push(optKey);
      }
    }
  }

  const firebaseProjectId = resolveExplicitFirebaseProjectId(env);
  const cloudRunProjectId = env.GOOGLE_CLOUD_PROJECT?.trim() || null;

  return {
    valid: missingRequiredKeys.length === 0,
    configuredKeys,
    missingRequiredKeys,
    missingOptionalServerKeys,
    crossProjectSeparationActive: Boolean(
      firebaseProjectId &&
        cloudRunProjectId &&
        firebaseProjectId !== cloudRunProjectId
    ),
    firebaseAdminMode: adminStatus.mode,
  };
}
