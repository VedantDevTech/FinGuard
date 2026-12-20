"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/features/auth/auth-context";
import { AuthSplitLayout } from "@/features/auth/components/auth-split-layout";
import { forgotPasswordSchema } from "@/features/auth/password-validation";

export default function ForgotPasswordPage() {
  const { requestPasswordReset } = useAuth();

  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSubmittedMessage(null);

    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setErrorMessage(
        parsed.error.issues[0]?.message ?? "Please enter a valid email address."
      );
      return;
    }

    setSubmitting(true);
    const outcome = await requestPasswordReset(parsed.data.email);
    setSubmitting(false);

    if (outcome.ok) {
      setSubmittedMessage(outcome.message);
      return;
    }

    setErrorMessage(outcome.message);
  };

  return (
    <AuthSplitLayout
      heading="Reset your password"
      subheading="Enter your email address and we'll send instructions to reset your password."
    >
      <div className="space-y-5">
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <label
              htmlFor="reset-email"
              className="block text-xs font-medium text-[#041335]"
            >
              Email address
            </label>
            <Input
              id="reset-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={submitting}
              data-testid="reset-email-input"
              className="h-11 rounded-xl"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            data-testid="reset-submit-btn"
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#041335] px-5 text-sm font-semibold text-white shadow-xs transition-all hover:bg-[#0a2158] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007A38]/40 disabled:opacity-60 cursor-pointer"
          >
            {submitting && (
              <Loader2 className="h-4 w-4 animate-spin text-[#00B44C]" />
            )}
            <span>{submitting ? "Sending link..." : "Send Reset Link"}</span>
          </button>
        </form>

        {submittedMessage && (
          <div
            role="status"
            data-testid="reset-generic-success"
            className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/75 p-4 text-xs leading-relaxed text-[#041335]"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#007A38]" />
            <span>{submittedMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            data-testid="reset-error-alert"
            className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs leading-relaxed text-amber-950"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="pt-1 text-center">
          <Link
            href="/login"
            data-testid="back-to-login-link"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#007A38] transition-colors hover:text-[#041335]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Sign In</span>
          </Link>
        </div>
      </div>
    </AuthSplitLayout>
  );
}
