"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Eye, EyeOff, Link2, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/features/auth/auth-context";
import {
  AuthSplitLayout,
  GoogleMark,
} from "@/features/auth/components/auth-split-layout";
import { emailSignInSchema } from "@/features/auth/password-validation";

export default function LoginPage() {
  const router = useRouter();
  const {
    user,
    loading,
    onboardingStatus,
    isConfigured,
    missingClientKeys,
    hasPendingGoogleLink,
    pendingLinkEmail,
    signInWithEmail,
    signInWithGoogle,
  } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submittingMode, setSubmittingMode] = useState<
    "email" | "google" | null
  >(null);
  const [feedback, setFeedback] = useState<{
    tone: "info" | "error";
    message: string;
  } | null>(null);

  useEffect(() => {
    if (pendingLinkEmail && !email) {
      setEmail(pendingLinkEmail);
    }
  }, [email, pendingLinkEmail]);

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

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const parsed = emailSignInSchema.safeParse({
      email,
      password,
      rememberMe,
    });

    if (!parsed.success) {
      setFeedback({
        tone: "error",
        message:
          parsed.error.issues[0]?.message ??
          "Please enter a valid email and password.",
      });
      return;
    }

    setSubmittingMode("email");
    const outcome = await signInWithEmail(
      parsed.data.email,
      parsed.data.password,
      parsed.data.rememberMe
    );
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

  const handleGoogleLogin = async () => {
    setFeedback(null);
    setSubmittingMode("google");
    const outcome = await signInWithGoogle(rememberMe);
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

  return (
    <AuthSplitLayout
      heading="Welcome back"
      subheading="Sign in to view your accounts, upcoming bills, and true safe-to-spend balance."
    >
      <div className="space-y-5">
        {hasPendingGoogleLink && (
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs leading-relaxed text-[#041335]">
            <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-[#007A38]" />
            <span>
              Enter your existing password once to verify ownership and link{" "}
              <strong>Continue with Google</strong> to your FinGuard account.
            </span>
          </div>
        )}

        <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <label
              htmlFor="login-email"
              className="block text-xs font-medium text-[#041335]"
            >
              Email address
            </label>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy}
              data-testid="login-email-input"
              className="h-11 rounded-xl"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="login-password"
              className="block text-xs font-medium text-[#041335]"
            >
              Password
            </label>
            <div className="relative">
              <Input
                id="login-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={busy}
                data-testid="login-password-input"
                className="h-11 rounded-xl pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                data-testid="login-toggle-password"
                className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 transition-colors hover:text-[#041335] cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <label className="inline-flex items-center gap-2 text-xs text-[#334155] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                disabled={busy}
                data-testid="login-remember-me"
                className="h-4 w-4 rounded border-slate-300 accent-[#041335]"
              />
              <span>Remember me</span>
            </label>

            <Link
              href="/forgot-password"
              data-testid="forgot-password-link"
              className="text-xs font-medium text-[#007A38] transition-colors hover:text-[#041335]"
            >
              Forgot password?
            </Link>
          </div>

          <button
            type="submit"
            disabled={busy}
            data-testid="email-signin-btn"
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#041335] px-5 text-sm font-semibold text-white shadow-xs transition-all hover:bg-[#0a2158] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007A38]/40 disabled:opacity-60 cursor-pointer"
          >
            {submittingMode === "email" && (
              <Loader2 className="h-4 w-4 animate-spin text-[#00B44C]" />
            )}
            <span>
              {submittingMode === "email" ? "Signing in..." : "Sign In"}
            </span>
          </button>
        </form>

        {/* Elegant OR Divider */}
        <div className="relative flex items-center py-1">
          <div className="grow border-t border-slate-200" />
          <span className="mx-3 shrink-0 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            OR
          </span>
          <div className="grow border-t border-slate-200" />
        </div>

        <button
          type="button"
          onClick={() => void handleGoogleLogin()}
          disabled={busy}
          data-testid="google-signin-btn"
          className="flex h-11 w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-[#041335] shadow-2xs transition-all hover:border-slate-300 hover:bg-[#F7F9FC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007A38]/40 disabled:opacity-60 cursor-pointer"
        >
          {submittingMode === "google" || loading ? (
            <Loader2 className="h-4 w-4 animate-spin text-[#007A38]" />
          ) : (
            <GoogleMark />
          )}
          <span>
            {loading
              ? "Checking session..."
              : submittingMode === "google"
                ? "Connecting with Google..."
                : "Continue with Google"}
          </span>
        </button>

        {feedback && (
          <div
            role="alert"
            data-testid="login-feedback-alert"
            className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs leading-relaxed ${
              feedback.tone === "info"
                ? "border-slate-200 bg-[#F7F9FC] text-[#334155]"
                : "border-amber-200 bg-amber-50/80 text-amber-950"
            }`}
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#007A38]" />
            <span>{feedback.message}</span>
          </div>
        )}

        {!isConfigured && (
          <div className="rounded-xl border border-slate-200/80 bg-[#F7F9FC] p-3.5 text-xs text-[#64748B]">
            Configure{" "}
            <code className="font-mono text-[11px] text-[#041335]">
              {missingClientKeys.join(", ")}
            </code>{" "}
            in <code className="font-mono text-[11px]">.env.local</code> to
            enable authentication.
          </div>
        )}

        <p className="pt-1 text-center text-xs text-[#64748B]">
          Don&apos;t have an account?{" "}
          <Link
            href="/signup"
            data-testid="goto-signup-link"
            className="font-semibold text-[#007A38] transition-colors hover:text-[#041335]"
          >
            Sign up
          </Link>
        </p>
      </div>
    </AuthSplitLayout>
  );
}
