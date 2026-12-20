"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  LogOut,
  MailCheck,
  RefreshCw,
} from "lucide-react";
import { useAuth } from "@/features/auth/auth-context";
import { AuthSplitLayout } from "@/features/auth/components/auth-split-layout";

const RESEND_COOLDOWN_SECONDS = 60;

export default function VerifyEmailPage() {
  const router = useRouter();
  const {
    user,
    loading,
    onboardingStatus,
    resendVerificationEmail,
    refreshEmailVerification,
    signOutUser,
  } = useAuth();

  const [checkingVerification, setCheckingVerification] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "info" | "error";
    message: string;
  } | null>(null);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (user.emailVerified && onboardingStatus !== "unknown") {
      router.replace(
        onboardingStatus === "completed" ? "/dashboard" : "/onboarding"
      );
    }
  }, [loading, onboardingStatus, router, user]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const handleVerifiedClick = async () => {
    setFeedback(null);
    setCheckingVerification(true);
    const result = await refreshEmailVerification();
    setCheckingVerification(false);

    if (result.verified && result.destination) {
      setFeedback({ tone: "success", message: result.message });
      router.replace(result.destination);
      return;
    }

    setFeedback({
      tone: "info",
      message: result.message,
    });
  };

  const handleResend = async () => {
    if (cooldown > 0) return;
    setFeedback(null);
    setResending(true);
    const result = await resendVerificationEmail();
    setResending(false);

    if (result.ok) {
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setFeedback({ tone: "success", message: result.message });
    } else {
      setFeedback({ tone: "error", message: result.message });
    }
  };

  const handleSwitchAccount = async () => {
    await signOutUser();
    router.replace("/login");
  };

  return (
    <AuthSplitLayout
      heading="Verify your email"
      subheading="Confirm your email address to unlock your private FinGuard AI financial workspace."
    >
      <div className="space-y-5">
        <div className="rounded-2xl border border-slate-200 bg-[#F7F9FC] p-5">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#00B44C]/15 text-[#007A38]">
              <MailCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-medium text-[#64748B]">
                Verification email sent to
              </p>
              <p
                data-testid="verification-target-email"
                className="truncate text-sm font-semibold text-[#041335]"
              >
                {user?.email ?? "your email address"}
              </p>
              <p className="pt-1 text-xs leading-relaxed text-[#64748B]">
                Open the link in that email, then click{" "}
                <strong className="font-medium text-[#041335]">
                  I&apos;ve verified my email
                </strong>{" "}
                below. Check your spam or promotions folder if it doesn&apos;t
                arrive within a minute.
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => void handleVerifiedClick()}
            disabled={checkingVerification || loading}
            data-testid="verified-email-continue-btn"
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#041335] px-5 text-sm font-semibold text-white shadow-xs transition-all hover:bg-[#0a2158] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007A38]/40 disabled:opacity-60 cursor-pointer"
          >
            {checkingVerification ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#00B44C]" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-[#00B44C]" />
            )}
            <span>
              {checkingVerification
                ? "Checking verification..."
                : "I've verified my email"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleResend()}
            disabled={resending || cooldown > 0 || loading}
            data-testid="resend-verification-btn"
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-[#041335] transition-all hover:bg-[#F7F9FC] disabled:opacity-60 cursor-pointer"
          >
            {resending ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#007A38]" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5 text-[#007A38]" />
            )}
            <span>
              {cooldown > 0
                ? `Resend email in ${cooldown}s`
                : "Resend verification email"}
            </span>
          </button>
        </div>

        {feedback && (
          <div
            role="status"
            data-testid="verify-email-feedback"
            className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs leading-relaxed ${
              feedback.tone === "success"
                ? "border-emerald-200 bg-emerald-50/75 text-[#007A38]"
                : feedback.tone === "info"
                  ? "border-slate-200 bg-[#F7F9FC] text-[#334155]"
                  : "border-amber-200 bg-amber-50/80 text-amber-950"
            }`}
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#007A38]" />
            <span>{feedback.message}</span>
          </div>
        )}

        <div className="border-t border-slate-100 pt-4 text-center">
          <button
            type="button"
            onClick={() => void handleSwitchAccount()}
            data-testid="verify-signout-btn"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] transition-colors hover:text-[#041335] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out or use a different email</span>
          </button>
        </div>
      </div>
    </AuthSplitLayout>
  );
}
