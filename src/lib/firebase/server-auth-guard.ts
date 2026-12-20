import "server-only";
import type { DecodedIdToken } from "firebase-admin/auth";
import { verifyFirebaseIdToken } from "./admin";

export interface VerifiedServerUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  signInProvider: string | null;
  name: string | null;
  picture: string | null;
}

export type ServerAuthInspection =
  | { status: "missing_or_invalid_token" }
  | { status: "unverified_email"; uid: string; email: string | null }
  | { status: "verified"; user: VerifiedServerUser };

/**
 * Determines whether a decoded Firebase ID token has a verified email address.
 * - Email/password users (`sign_in_provider === "password"`) MUST have `email_verified === true`.
 * - Google OAuth users (`sign_in_provider === "google.com"`) are verified unless explicitly marked `false`.
 */
export function isDecodedTokenEmailVerified(decoded: DecodedIdToken): boolean {
  const provider = decoded.firebase?.sign_in_provider ?? null;
  if (decoded.email_verified === true) {
    return true;
  }
  if (provider === "google.com" && decoded.email_verified !== false) {
    return true;
  }
  return false;
}

/**
 * Inspects an incoming Request's Bearer token, distinguishing missing/invalid tokens
 * from authenticated-but-unverified email accounts.
 */
export async function inspectRequestAuthUser(
  request: Request
): Promise<ServerAuthInspection> {
  const authHeader = request.headers.get("authorization") ?? "";
  if (!authHeader.toLowerCase().startsWith("bearer ")) {
    return { status: "missing_or_invalid_token" };
  }

  const rawToken = authHeader.slice(7).trim();
  if (!rawToken) {
    return { status: "missing_or_invalid_token" };
  }

  try {
    const decoded = await verifyFirebaseIdToken(rawToken);
    if (!decoded || !decoded.uid) {
      return { status: "missing_or_invalid_token" };
    }

    const email = typeof decoded.email === "string" ? decoded.email : null;
    const signInProvider = decoded.firebase?.sign_in_provider ?? null;
    const emailVerified = isDecodedTokenEmailVerified(decoded);

    if (!emailVerified) {
      return {
        status: "unverified_email",
        uid: decoded.uid,
        email,
      };
    }

    return {
      status: "verified",
      user: {
        uid: decoded.uid,
        email,
        emailVerified: true,
        signInProvider,
        name: typeof decoded.name === "string" ? decoded.name : null,
        picture: typeof decoded.picture === "string" ? decoded.picture : null,
      },
    };
  } catch {
    // Never log raw tokens or sensitive error payloads
    return { status: "missing_or_invalid_token" };
  }
}

/**
 * Extracts and verifies a Firebase Bearer ID token from an incoming server Request,
 * strictly requiring a verified email before granting access to personal financial data.
 * Never trusts client-provided user IDs in query params or JSON bodies.
 */
export async function requireVerifiedAuthUser(
  request: Request
): Promise<VerifiedServerUser | null> {
  const inspection = await inspectRequestAuthUser(request);
  if (inspection.status !== "verified") {
    return null;
  }
  return inspection.user;
}
