"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { FinGuardLogo } from "@/components/brand/finguard-logo";
import { useAuth } from "@/features/auth/auth-context";

export default function LoginPage() {
  const router = useRouter();
  const {
    user,
    loading,
    onboardingStatus,
    isConfigured,
    missingClientKeys,
    signInWithGoogle,
  } = useAuth();

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "info" | "error";
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!loading && user && onboardingStatus !== "unknown") {
      router.replace(
        onboardingStatus === "completed" ? "/dashboard" : "/onboarding"
      );
    }
  }, [loading, onboardingStatus, router, user]);

  const handleGoogleLogin = async () => {
    setFeedback(null);
    setSubmitting(true);
    const outcome = await signInWithGoogle();
    setSubmitting(false);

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

  return (
    <div className="grid min-h-screen grid-cols-1 bg-white lg:grid-cols-12">
      {/* Left Column: Clean Authentication Experience */}
      <div className="flex flex-col justify-between px-6 py-8 sm:px-12 lg:col-span-6 xl:px-16">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-medium text-[#64748B] transition-colors hover:text-[#041335]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to home</span>
          </Link>
        </div>

        <main className="mx-auto my-12 w-full max-w-[400px]">
          <FinGuardLogo size="lg" />

          <h1 className="mt-7 text-3xl font-semibold tracking-[-0.025em] text-[#041335]">
            Welcome to FinGuard AI
          </h1>
          <p className="mt-2 text-base font-medium text-[#007A38]">
            Know what you can truly afford.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-[#64748B]">
            Sign in with your Google account to access your private financial
            guardian, manage accounts and obligations, and track your true
            spending cushion.
          </p>

          <div className="mt-8 space-y-4">
            <button
              type="button"
              onClick={() => void handleGoogleLogin()}
              disabled={submitting || loading}
              data-testid="google-signin-btn"
              className="flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-[#041335] shadow-xs transition-all hover:border-slate-300 hover:bg-[#F7F9FC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007A38]/40 disabled:opacity-60 cursor-pointer"
            >
              {submitting || loading ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#007A38]" />
              ) : (
                <GoogleMark />
              )}
              <span>
                {loading
                  ? "Checking session..."
                  : submitting
                    ? "Signing in with Google..."
                    : "Continue with Google"}
              </span>
            </button>

            {feedback && (
              <div
                role="alert"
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
              <div className="rounded-xl border border-slate-200/80 bg-[#F7F9FC] p-4 text-xs leading-relaxed text-[#64748B]">
                <p className="font-semibold text-[#041335]">
                  Firebase Client Keys Pending
                </p>
                <p className="mt-1">
                  Add{" "}
                  <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px] text-[#041335]">
                    {missingClientKeys.join(" & ")}
                  </code>{" "}
                  from Firebase Console (
                  <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px] text-[#041335]">
                    finguard-c7d39
                  </code>
                  ) to{" "}
                  <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px] text-[#041335]">
                    .env.local
                  </code>{" "}
                  to activate live Google OAuth.
                </p>
              </div>
            )}
          </div>

          {/* Privacy Assurance */}
          <div className="mt-9 space-y-3 border-t border-slate-100 pt-6 text-xs text-[#64748B]">
            <div className="flex items-start gap-2.5">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#007A38]" />
              <span>
                <strong className="font-medium text-[#041335]">
                  Strict Privacy Boundary:
                </strong>{" "}
                We never request internet banking passwords, UPI PINs, OTPs,
                CVVs, or full card numbers.
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#007A38]" />
              <span>
                Your financial workspace is isolated to your verified Google
                account and never mixed with public sample data.
              </span>
            </div>
          </div>
        </main>

        <footer className="text-xs text-[#64748B]">
          © {new Date().getFullYear()} FinGuard AI · Personal Financial
          Intelligence
        </footer>
      </div>

      {/* Right Column: Elegant Financial Product Illustration */}
      <div className="relative hidden overflow-hidden bg-[#041335] lg:col-span-6 lg:flex lg:flex-col lg:justify-between lg:p-14 xl:p-16 text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -right-20 h-[440px] w-[440px] rounded-full bg-[#00B44C]/18 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 h-80 w-80 rounded-full bg-[#00B44C]/10 blur-3xl"
        />

        <div className="relative flex items-center gap-2 text-xs font-medium text-[#34D399]">
          <Sparkles className="h-3.5 w-3.5" />
          <span>Proactive Personal Finance · Powered by Google Gemini</span>
        </div>

        {/* Architectural Product Illustration */}
        <div className="relative my-auto py-8">
          <div className="rounded-2xl border border-white/12 bg-white/[0.06] p-7 backdrop-blur-md shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white p-1.5">
                  <Image
                    src="/finguard-logo.png"
                    alt=""
                    width={28}
                    height={28}
                    unoptimized
                    className="object-contain"
                  />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">
                    Personal Safe-to-Spend Vault
                  </p>
                  <p className="text-xs text-slate-400">
                    Bills &amp; goals accounted for first
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#00B44C]/20 px-2.5 py-1 text-[11px] font-semibold text-[#34D399]">
                <CheckCircle2 className="h-3 w-3" />
                Protected
              </span>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-4">
              <div className="rounded-xl bg-white/[0.05] p-4">
                <p className="text-[11px] text-slate-400">
                  Monthly Commitments
                </p>
                <p className="mt-1 font-mono-tabular text-xl font-semibold text-white">
                  Reserved First
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Rent, utilities, EMIs &amp; cards
                </p>
              </div>
              <div className="rounded-xl bg-[#00B44C]/15 p-4 ring-1 ring-inset ring-[#00B44C]/30">
                <p className="text-[11px] text-[#34D399]">True Daily Clarity</p>
                <p className="mt-1 font-mono-tabular text-xl font-semibold text-white">
                  Spend Confidently
                </p>
                <p className="mt-1 text-[11px] text-emerald-200/80">
                  Zero emergency reserve drift
                </p>
              </div>
            </div>

            {/* Clean Allocation Bar Visual */}
            <div className="mt-6 space-y-2">
              <div className="flex justify-between text-[11px] text-slate-300">
                <span>Protected Savings</span>
                <span>Monthly Bills</span>
                <span className="text-[#34D399] font-medium">
                  Safe to Spend
                </span>
              </div>
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                <div className="w-[34%] bg-white/75" />
                <div className="w-[46%] bg-slate-400/70" />
                <div className="w-[20%] bg-[#00B44C]" />
              </div>
            </div>
          </div>
        </div>

        <div className="relative text-xs leading-relaxed text-slate-400">
          Virtual savings and obligation reservations are planning guardrails—your
          real bank funds always remain untouched in your own accounts.
        </div>
      </div>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v2.98h3.86c2.26-2.09 3.56-5.17 3.56-8.8z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-2.98c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.31c-.24-.72-.38-1.49-.38-2.31s.14-1.59.38-2.31V6.6H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.4l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.6l3.98 3.09c.95-2.85 3.6-4.94 6.73-4.94z"
      />
    </svg>
  );
}
