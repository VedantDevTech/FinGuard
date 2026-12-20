import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getAuthSession } from "@/app/api/auth/session/route";
import { POST as postInsights } from "@/app/api/insights/route";
import {
  GENERIC_PASSWORD_RESET_MESSAGE,
  isFirebaseUserVerified,
  mapFirebaseAuthErrorCode,
} from "@/features/auth/auth-helpers";
import {
  emailSignInSchema,
  emailSignUpSchema,
  evaluatePasswordStrength,
  forgotPasswordSchema,
} from "@/features/auth/password-validation";
import * as firebaseAdminModule from "@/lib/firebase/admin";
import { isDecodedTokenEmailVerified } from "@/lib/firebase/server-auth-guard";
import type { User } from "firebase/auth";

describe("Authentication Enhancement — Email/Password, Verification, Linking & Backend Guards", () => {
  describe("Password Strength & Registration Validation", () => {
    it("grades passwords accurately from empty/weak through strong", () => {
      expect(evaluatePasswordStrength("").tier).toBe("empty");
      expect(evaluatePasswordStrength("short1!").tier).toBe("weak");
      expect(evaluatePasswordStrength("short1!").isAcceptable).toBe(false);

      const fair = evaluatePasswordStrength("alllowercase9");
      expect(fair.tier).toBe("fair");
      expect(fair.isAcceptable).toBe(true);

      const good = evaluatePasswordStrength("FinGuard2026");
      expect(["good", "strong"]).toContain(good.tier);
      expect(good.isAcceptable).toBe(true);

      const strong = evaluatePasswordStrength("FinGuard@2026#Safe");
      expect(strong.tier).toBe("strong");
      expect(strong.score).toBe(4);
      expect(strong.isAcceptable).toBe(true);
    });

    it("enforces full name, matching passwords, acceptable strength, and terms acceptance on /signup", () => {
      expect(
        emailSignUpSchema.safeParse({
          fullName: "Aarav Kulkarni",
          email: "aarav@example.com",
          password: "FinGuard@2026",
          confirmPassword: "FinGuard@2026",
          acceptTerms: true,
        }).success
      ).toBe(true);

      // Mismatched confirm password rejected
      const mismatch = emailSignUpSchema.safeParse({
        fullName: "Aarav Kulkarni",
        email: "aarav@example.com",
        password: "FinGuard@2026",
        confirmPassword: "DifferentPassword@2026",
        acceptTerms: true,
      });
      expect(mismatch.success).toBe(false);

      // Unchecked terms rejected
      const noTerms = emailSignUpSchema.safeParse({
        fullName: "Aarav Kulkarni",
        email: "aarav@example.com",
        password: "FinGuard@2026",
        confirmPassword: "FinGuard@2026",
        acceptTerms: false,
      });
      expect(noTerms.success).toBe(false);

      // Weak password (< 8 chars or single character class) rejected
      const weak = emailSignUpSchema.safeParse({
        fullName: "Aarav Kulkarni",
        email: "aarav@example.com",
        password: "password",
        confirmPassword: "password",
        acceptTerms: true,
      });
      expect(weak.success).toBe(false);
    });

    it("validates login (with Remember Me) and forgot-password schemas", () => {
      const loginParsed = emailSignInSchema.safeParse({
        email: "  user@example.com ",
        password: "SecretPassword!9",
        rememberMe: false,
      });
      expect(loginParsed.success).toBe(true);
      if (loginParsed.success) {
        expect(loginParsed.data.email).toBe("user@example.com");
        expect(loginParsed.data.rememberMe).toBe(false);
      }

      expect(forgotPasswordSchema.safeParse({ email: "not-an-email" }).success).toBe(
        false
      );
      expect(
        forgotPasswordSchema.safeParse({ email: "reset@example.com" }).success
      ).toBe(true);
      expect(GENERIC_PASSWORD_RESET_MESSAGE).toContain("If an account is associated");
    });
  });

  describe("Cross-Provider Collision & Firebase Error Handling", () => {
    it("maps invalid credentials, weak passwords, rate limits, network errors, and provider collisions safely", () => {
      expect(mapFirebaseAuthErrorCode("auth/invalid-credential").message).toContain(
        "Incorrect email or password"
      );
      expect(
        mapFirebaseAuthErrorCode("auth/email-already-in-use").emailAlreadyInUse
      ).toBe(true);
      expect(
        mapFirebaseAuthErrorCode("auth/account-exists-with-different-credential")
          .requiresExistingPasswordLink
      ).toBe(true);
      expect(mapFirebaseAuthErrorCode("auth/weak-password").message).toContain(
        "too weak"
      );
      expect(mapFirebaseAuthErrorCode("auth/too-many-requests").message).toContain(
        "Too many attempts"
      );
      expect(
        mapFirebaseAuthErrorCode("auth/network-request-failed").message
      ).toContain("Network connection");
      expect(mapFirebaseAuthErrorCode("auth/popup-closed-by-user").cancelled).toBe(
        true
      );
    });

    it("distinguishes unverified password users from verified password and Google OAuth users", () => {
      const unverifiedEmailUser = {
        uid: "u-email-1",
        emailVerified: false,
        providerData: [{ providerId: "password" }],
      } as unknown as User;
      expect(isFirebaseUserVerified(unverifiedEmailUser)).toBe(false);

      const verifiedEmailUser = {
        uid: "u-email-1",
        emailVerified: true,
        providerData: [{ providerId: "password" }],
      } as unknown as User;
      expect(isFirebaseUserVerified(verifiedEmailUser)).toBe(true);

      const unverifiedGoogleUser = {
        uid: "u-google-unverified",
        emailVerified: false,
        providerData: [{ providerId: "google.com" }],
      } as unknown as User;
      expect(isFirebaseUserVerified(unverifiedGoogleUser)).toBe(false);

      const googleUser = {
        uid: "u-google-1",
        emailVerified: true,
        providerData: [{ providerId: "google.com" }],
      } as unknown as User;
      expect(isFirebaseUserVerified(googleUser)).toBe(true);
    });
  });

  describe("Backend & Firestore Email Verification Enforcement", () => {
    const originalEnv = { ...process.env };

    beforeEach(() => {
      process.env = {
        ...originalEnv,
        FIREBASE_PROJECT_ID: "finguard-c7d39",
      };
      delete process.env.GEMINI_API_KEY;
    });

    afterEach(() => {
      vi.restoreAllMocks();
      process.env = { ...originalEnv };
    });

    it("blocks unverified email/password ID tokens (403 on /api/auth/session, 401 on personal API routes) and allows verified email/password tokens", async () => {
      // 1. Unverified password user token
      vi.spyOn(firebaseAdminModule, "verifyFirebaseIdToken").mockResolvedValue({
        uid: "uid-unverified-pw",
        aud: "finguard-c7d39",
        iss: "https://securetoken.google.com/finguard-c7d39",
        auth_time: 1700000000,
        exp: 1900000000,
        iat: 1700000000,
        sub: "uid-unverified-pw",
        email: "newuser@example.com",
        email_verified: false,
        firebase: { identities: {}, sign_in_provider: "password" },
      });

      const sessionUnverified = await getAuthSession(
        new Request("http://localhost:3000/api/auth/session", {
          headers: { Authorization: "Bearer unverified-email-token" },
        })
      );
      expect(sessionUnverified.status).toBe(403);
      const unverifiedBody = (await sessionUnverified.json()) as {
        authenticated: boolean;
        emailVerified: boolean;
      };
      expect(unverifiedBody.authenticated).toBe(false);
      expect(unverifiedBody.emailVerified).toBe(false);

      // Personal financial insight route must ALSO reject unverified email user
      const blockedPersonalInsight = await postInsights(
        new Request("http://localhost:3000/api/insights", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer unverified-email-token",
          },
          body: JSON.stringify({
            scope: "personal",
            deterministicSnapshot: {
              activeCycleMonth: "2026-12",
              combinedBankBalanceFormatted: "₹1,50,000",
              protectedSavingsFormatted: "₹50,000",
              remainingUnpaidObligationsFormatted: "₹70,000",
              remainingSavingsGoalFormatted: "₹10,000",
              uncoveredCreditCommitmentsFormatted: "₹0",
              safeToSpendFormatted: "₹20,000",
              isShortfall: false,
              shortfallFormatted: "₹0",
              daysUntilNextSalary: 12,
              dailyAllowanceFormatted: "₹1,667",
              monthlySalaryFormatted: "₹1,00,000",
              topSpendingCategories: [],
              upcomingDueSoonTitles: [],
              flaggedTransactionCount: 0,
            },
          }),
        })
      );
      expect(blockedPersonalInsight.status).toBe(401);

      // 2. After clicking verification link & refreshing token -> email_verified: true -> 200 OK
      vi.spyOn(firebaseAdminModule, "verifyFirebaseIdToken").mockResolvedValue({
        uid: "uid-unverified-pw",
        aud: "finguard-c7d39",
        iss: "https://securetoken.google.com/finguard-c7d39",
        auth_time: 1700000000,
        exp: 1900000000,
        iat: 1700000000,
        sub: "uid-unverified-pw",
        email: "newuser@example.com",
        email_verified: true,
        firebase: { identities: {}, sign_in_provider: "password" },
      });

      const sessionVerified = await getAuthSession(
        new Request("http://localhost:3000/api/auth/session", {
          headers: { Authorization: "Bearer refreshed-verified-token" },
        })
      );
      expect(sessionVerified.status).toBe(200);
      const verifiedBody = (await sessionVerified.json()) as {
        authenticated: boolean;
        emailVerified: boolean;
      };
      expect(verifiedBody.authenticated).toBe(true);
      expect(verifiedBody.emailVerified).toBe(true);
    });

    it("enforces email_verified in firestore.rules and rejects unverified Google tokens", () => {
      const rules = fs.readFileSync(
        path.join(process.cwd(), "firestore.rules"),
        "utf8"
      );
      expect(rules).toContain("request.auth.token.email_verified == true");
      expect(rules).not.toContain(
        "request.auth.token.firebase.sign_in_provider == 'google.com'"
      );

      expect(
        isDecodedTokenEmailVerified({
          uid: "g-unverified",
          aud: "finguard-c7d39",
          iss: "https://securetoken.google.com/finguard-c7d39",
          auth_time: 1,
          exp: 2,
          iat: 1,
          sub: "g-unverified",
          email_verified: false,
          firebase: { identities: {}, sign_in_provider: "google.com" },
        })
      ).toBe(false);

      expect(
        isDecodedTokenEmailVerified({
          uid: "g1",
          aud: "finguard-c7d39",
          iss: "https://securetoken.google.com/finguard-c7d39",
          auth_time: 1,
          exp: 2,
          iat: 1,
          sub: "g1",
          email_verified: true,
          firebase: { identities: {}, sign_in_provider: "google.com" },
        })
      ).toBe(true);
    });
  });
});
