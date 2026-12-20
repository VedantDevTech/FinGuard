"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  Link2,
  Loader2,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/features/auth/auth-context";
import {
  AuthSplitLayout,
  GoogleMark,
} from "@/features/auth/components/auth-split-layout";
import {
  emailSignUpSchema,
  evaluatePasswordStrength,
} from "@/features/auth/password-validation";
import { cn } from "@/lib/utils";

export default function SignUpPage() {
  const router = useRouter();
  const {
    user,
    loading,
    onboardingStatus,
    hasPendingPasswordLink,
    registerWithEmail,
    signInWithGoogle,
    linkPendingPasswordAfterGoogleAuth,
  } = useAuth();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [showTermsDetails, setShowTermsDetails] = useState(false);

  const [submittingMode, setSubmittingMode] = useState<
    "signup" | "google" | "link_google" | null
  >(null);
  const [feedback, setFeedback] = useState<{
    tone: "info" | "error";
    message: string;
  } | null>(null);

  const strength = useMemo(
    () => evaluatePasswordStrength(password),
    [password]
  );

  useEffect(() => {
    if (loading || !user) return;
    if (!user.emailVerified) {
      router.replace("/verify-email");
      return;
    }
    if (onboardingStatus !== "unknown") {
      router.replace(
        onboardingStatus === "completed" ? "/dashboard" : "/onboarding"
      );
    }
  }, [loading, onboardingStatus, router, user]);

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const parsed = emailSignUpSchema.safeParse({
      fullName,
      email,
      password,
      confirmPassword,
      acceptTerms,
    });

    if (!parsed.success) {
      setFeedback({
        tone: "error",
        message:
          parsed.error.issues[0]?.message ??
          "Please review the highlighted registration fields.",
      });
      return;
    }

    setSubmittingMode("signup");
    const outcome = await registerWithEmail({
      fullName: parsed.data.fullName,
      email: parsed.data.email,
      password: parsed.data.password,
    });
    setSubmittingMode(null);

    if (outcome.ok && outcome.destination) {
      router.push(outcome.destination);
      return;
    }

    if (outcome.errorMessage) {
      setFeedback({
        tone: "error",
        message: outcome.errorMessage,
      });
    }
  };

  const handleGoogleSignUp = async () => {
    setFeedback(null);
    setSubmittingMode("google");
    const outcome = await signInWithGoogle(true);
    setSubmittingMode(null);

    if (outcome.ok && outcome.destination) {
      router.push(outcome.destination);
      return;
    }

    if (outcome.requiresExistingPasswordLink) {
      router.push("/login");
      return;
    }

    if (outcome.errorMessage) {
      setFeedback({
        tone: outcome.cancelled ? "info" : "error",
        message: outcome.errorMessage,
      });
    }
  };

  const handleLinkPasswordViaGoogle = async () => {
    setFeedback(null);
    setSubmittingMode("link_google");
    const outcome = await linkPendingPasswordAfterGoogleAuth();
    setSubmittingMode(null);

    if (outcome.ok && outcome.destination) {
      router.push(outcome.destination);
      return;
    }

    if (outcome.errorMessage) {
      setFeedback({
        tone: outcome.cancelled ? "info" : "error",
        message: outcome.errorMessage,
      });
    }
  };

  const busy = Boolean(submittingMode) || loading;

  const strengthColor =
    strength.tier === "strong"
      ? "bg-[#00B44C]"
      : strength.tier === "good"
        ? "bg-emerald-500"
        : strength.tier === "fair"
          ? "bg-amber-500"
          : "bg-red-500";

  return (
    <AuthSplitLayout
      heading="Create your account"
      subheading="Bring your accounts, bills, and savings goals into one calm view."
    >
      <div className="space-y-4">
        <form onSubmit={(e) => void handleSignUp(e)} className="space-y-3.5" noValidate>
          <div className="space-y-1">
            <label
              htmlFor="signup-name"
              className="block text-xs font-medium text-[#041335]"
            >
              Full name
            </label>
            <Input
              id="signup-name"
              type="text"
              autoComplete="name"
              placeholder="Aarav Kulkarni"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              disabled={busy}
              data-testid="signup-name-input"
              className="h-10 rounded-xl"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="signup-email"
              className="block text-xs font-medium text-[#041335]"
            >
              Email address
            </label>
            <Input
              id="signup-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy}
              data-testid="signup-email-input"
              className="h-10 rounded-xl"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="signup-password"
              className="block text-xs font-medium text-[#041335]"
            >
              Password
            </label>
            <div className="relative">
              <Input
                id="signup-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="At least 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={busy}
                data-testid="signup-password-input"
                className="h-10 rounded-xl pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                data-testid="signup-toggle-password"
                className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-[#041335] cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>

            {/* Password Strength Indicator */}
            <div
              data-testid="password-strength-meter"
              className="space-y-1.5 pt-0.5"
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-500">Password strength</span>
                <span
                  className={cn(
                    "font-semibold",
                    strength.tier === "strong" || strength.tier === "good"
                      ? "text-[#007A38]"
                      : strength.tier === "fair"
                        ? "text-amber-700"
                        : strength.tier === "weak"
                          ? "text-red-600"
                          : "text-slate-400"
                  )}
                >
                  {strength.label}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[1, 2, 3, 4].map((step) => (
                  <div
                    key={step}
                    className={cn(
                      "h-1.5 rounded-full transition-colors",
                      strength.score >= step ? strengthColor : "bg-slate-200"
                    )}
                  />
                ))}
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
                <StrengthRule met={strength.checks.minLength} label="8+ chars" />
                <StrengthRule
                  met={strength.checks.hasLowerAndUpper}
                  label="Upper & lower"
                />
                <StrengthRule met={strength.checks.hasNumber} label="Number" />
                <StrengthRule met={strength.checks.hasSymbol} label="Symbol" />
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="signup-confirm-password"
              className="block text-xs font-medium text-[#041335]"
            >
              Confirm password
            </label>
            <div className="relative">
              <Input
                id="signup-confirm-password"
                type={showConfirmPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Re-enter your password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={busy}
                data-testid="signup-confirm-password-input"
                className="h-10 rounded-xl pr-10"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((v) => !v)}
                aria-label={
                  showConfirmPassword
                    ? "Hide confirm password"
                    : "Show confirm password"
                }
                className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-[#041335] cursor-pointer"
              >
                {showConfirmPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <div className="space-y-2 pt-0.5">
            <label className="flex items-start gap-2.5 text-xs text-[#334155] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={acceptTerms}
                onChange={(e) => setAcceptTerms(e.target.checked)}
                disabled={busy}
                data-testid="signup-terms-checkbox"
                className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[#041335]"
              />
              <span>
                I agree to FinGuard AI&apos;s{" "}
                <button
                  type="button"
                  onClick={() => setShowTermsDetails((v) => !v)}
                  className="font-semibold text-[#007A38] underline underline-offset-2 hover:text-[#041335] cursor-pointer"
                >
                  Terms &amp; Privacy Commitment
                </button>
                .
              </span>
            </label>

            {showTermsDetails && (
              <div className="rounded-xl border border-slate-200 bg-[#F7F9FC] p-3 text-[11px] leading-relaxed text-[#475569]">
                FinGuard AI provides personal budgeting, virtual safe-to-spend
                reservations, and advisory fraud indicators. Your data is
                isolated to your verified account, raw bank credentials or PINs
                are never requested, and virtual reservations never lock real
                bank funds.
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={busy}
            data-testid="signup-submit-btn"
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#041335] px-5 text-sm font-semibold text-white shadow-xs transition-all hover:bg-[#0a2158] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007A38]/40 disabled:opacity-60 cursor-pointer"
          >
            {submittingMode === "signup" && (
              <Loader2 className="h-4 w-4 animate-spin text-[#00B44C]" />
            )}
            <span>
              {submittingMode === "signup"
                ? "Creating account..."
                : "Create Account"}
            </span>
          </button>
        </form>

        {feedback && (
          <div
            role="alert"
            data-testid="signup-feedback-alert"
            className={`flex flex-col gap-2.5 rounded-xl border p-3.5 text-xs leading-relaxed ${
              feedback.tone === "info"
                ? "border-slate-200 bg-[#F7F9FC] text-[#334155]"
                : "border-amber-200 bg-amber-50/80 text-amber-950"
            }`}
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#007A38]" />
              <span>{feedback.message}</span>
            </div>

            {hasPendingPasswordLink && (
              <button
                type="button"
                onClick={() => void handleLinkPasswordViaGoogle()}
                disabled={busy}
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-[#041335] px-3.5 text-xs font-semibold text-white hover:bg-[#0a2158] cursor-pointer"
              >
                {submittingMode === "link_google" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#00B44C]" />
                ) : (
                  <Link2 className="h-3.5 w-3.5 text-[#00B44C]" />
                )}
                <span>Verify with Google to link this password</span>
              </button>
            )}
          </div>
        )}

        {/* OR Divider */}
        <div className="relative flex items-center py-0.5">
          <div className="grow border-t border-slate-200" />
          <span className="mx-3 shrink-0 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            OR
          </span>
          <div className="grow border-t border-slate-200" />
        </div>

        <button
          type="button"
          onClick={() => void handleGoogleSignUp()}
          disabled={busy}
          data-testid="signup-google-btn"
          className="flex h-11 w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-[#041335] shadow-2xs transition-all hover:border-slate-300 hover:bg-[#F7F9FC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007A38]/40 disabled:opacity-60 cursor-pointer"
        >
          {submittingMode === "google" ? (
            <Loader2 className="h-4 w-4 animate-spin text-[#007A38]" />
          ) : (
            <GoogleMark />
          )}
          <span>Continue with Google</span>
        </button>

        <p className="pt-1 text-center text-xs text-[#64748B]">
          Already have an account?{" "}
          <Link
            href="/login"
            data-testid="goto-login-link"
            className="font-semibold text-[#007A38] transition-colors hover:text-[#041335]"
          >
            Sign in
          </Link>
        </p>
      </div>
    </AuthSplitLayout>
  );
}

function StrengthRule({ met, label }: { met: boolean; label: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1",
        met ? "font-medium text-[#007A38]" : "text-slate-400"
      )}
    >
      <Check className="h-3 w-3" />
      <span>{label}</span>
    </span>
  );
}
