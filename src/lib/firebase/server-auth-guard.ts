import "server-only";
import { verifyFirebaseIdToken } from "./admin";

export interface VerifiedServerUser {
  uid: string;
  email: string | null;
  name: string | null;
  picture: string | null;
}

/**
 * Extracts and verifies a Firebase Bearer ID token from an incoming server Request.
 * Never trusts client-provided user IDs in query params or JSON bodies.
 */
export async function requireVerifiedAuthUser(
  request: Request
): Promise<VerifiedServerUser | null> {
  const authHeader = request.headers.get("authorization") ?? "";
  if (!authHeader.toLowerCase().startsWith("bearer ")) {
    return null;
  }

  const rawToken = authHeader.slice(7).trim();
  if (!rawToken) {
    return null;
  }

  try {
    const decoded = await verifyFirebaseIdToken(rawToken);
    if (!decoded || !decoded.uid) {
      return null;
    }

    return {
      uid: decoded.uid,
      email: typeof decoded.email === "string" ? decoded.email : null,
      name: typeof decoded.name === "string" ? decoded.name : null,
      picture: typeof decoded.picture === "string" ? decoded.picture : null,
    };
  } catch {
    // Never log raw tokens or sensitive error payloads
    return null;
  }
}
