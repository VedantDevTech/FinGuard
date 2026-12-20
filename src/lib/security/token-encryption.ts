import "server-only";
import crypto from "node:crypto";

export interface EncryptedTokenEnvelope {
  alg: "aes-256-gcm";
  ivBase64: string;
  authTagBase64: string;
  ciphertextBase64: string;
  encryptedAtIso: string;
}

function deriveEncryptionKey(rawSecret: string): Buffer {
  const clean = rawSecret.trim();
  if (clean.length < 16) {
    throw new Error(
      "OAUTH_TOKEN_ENCRYPTION_KEY must be at least 16 characters to encrypt OAuth tokens."
    );
  }
  return crypto.scryptSync(clean, "finguard-ai-oauth-vault-v1", 32);
}

/**
 * Encrypts OAuth refresh/access tokens server-side using AES-256-GCM
 * with a random 96-bit IV and 128-bit authentication tag.
 */
export function encryptOAuthTokenPayload(
  plaintextJson: string,
  secretKey = process.env.OAUTH_TOKEN_ENCRYPTION_KEY ?? ""
): EncryptedTokenEnvelope {
  const key = deriveEncryptionKey(secretKey);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);

  const encrypted = Buffer.concat([
    cipher.update(plaintextJson, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return {
    alg: "aes-256-gcm",
    ivBase64: iv.toString("base64"),
    authTagBase64: authTag.toString("base64"),
    ciphertextBase64: encrypted.toString("base64"),
    encryptedAtIso: new Date().toISOString(),
  };
}

/**
 * Decrypts an AES-256-GCM OAuth token envelope on the server.
 */
export function decryptOAuthTokenPayload(
  envelope: EncryptedTokenEnvelope,
  secretKey = process.env.OAUTH_TOKEN_ENCRYPTION_KEY ?? ""
): string {
  if (envelope.alg !== "aes-256-gcm") {
    throw new Error("Unsupported token encryption algorithm.");
  }
  const key = deriveEncryptionKey(secretKey);
  const iv = Buffer.from(envelope.ivBase64, "base64");
  const authTag = Buffer.from(envelope.authTagBase64, "base64");
  const ciphertext = Buffer.from(envelope.ciphertextBase64, "base64");

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

/**
 * Creates a short-lived HMAC-SHA256 signed OAuth `state` parameter bound to `uid`
 * to prevent OAuth callback CSRF attacks.
 */
export function createSignedOAuthState(
  uid: string,
  secretKey = process.env.OAUTH_TOKEN_ENCRYPTION_KEY ?? ""
): string {
  const payload = JSON.stringify({
    uid,
    nonce: crypto.randomBytes(12).toString("hex"),
    expMs: Date.now() + 10 * 60 * 1000, // 10 minutes
  });
  const encoded = Buffer.from(payload, "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", deriveEncryptionKey(secretKey))
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySignedOAuthState(
  stateToken: string,
  secretKey = process.env.OAUTH_TOKEN_ENCRYPTION_KEY ?? ""
): { valid: boolean; uid?: string } {
  const parts = stateToken.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false };
  }
  try {
    const expectedSig = crypto
      .createHmac("sha256", deriveEncryptionKey(secretKey))
      .update(parts[0])
      .digest("base64url");

    const a = Buffer.from(parts[1]);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false };
    }

    const decoded = JSON.parse(
      Buffer.from(parts[0], "base64url").toString("utf8")
    ) as { uid?: string; expMs?: number };

    if (!decoded.uid || !decoded.expMs || Date.now() > decoded.expMs) {
      return { valid: false };
    }
    return { valid: true, uid: decoded.uid };
  } catch {
    return { valid: false };
  }
}
