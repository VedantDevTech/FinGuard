"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookmarkCheck,
  Check,
  Loader2,
} from "lucide-react";
import { FinGuardLogo } from "@/components/brand/finguard-logo";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-context";
import {
  commitCompletedOnboardingToFirestore,
  loadOnboardingDraftFromFirestore,
  saveOnboardingDraftToFirestore,
} from "@/features/persistence/firestore-ledger-service";
import {
  onboardingDraftSchema,
  type OnboardingDraft,
} from "@/features/persistence/schemas";
import { cn } from "@/lib/utils";
import { createInitialOnboardingDraft } from "./default-draft";
import {
  Step1AboutYou,
  Step2Income,
  Step3BankAccounts,
} from "./steps/steps-1-to-3";
import {
  Step4MonthlyExpenses,
  Step5CardsAndLoans,
  Step6SavingsAndGoals,
  Step7FinancialSummary,
} from "./steps/steps-4-to-7";

const STEP_TITLES = [
  { step: 1, short: "About You" },
  { step: 2, short: "Income" },
  { step: 3, short: "Accounts" },
  { step: 4, short: "Expenses" },
  { step: 5, short: "Cards & Loans" },
  { step: 6, short: "Savings Goals" },
  { step: 7, short: "Summary" },
] as const;

export function OnboardingWizard() {
  const router = useRouter();
  const { user, loading: authLoading, refreshOnboardingStatus } = useAuth();

  const [draft, setDraft] = useState<OnboardingDraft | null>(null);
  const [loadingDraft, setLoadingDraft] = useState(true);
  const [savingLater, setSavingLater] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (!user.emailVerified) {
      router.replace("/verify-email");
      return;
    }

    let cancelled = false;
    const init = async () => {
      setLoadingDraft(true);
      try {
        const saved = await loadOnboardingDraftFromFirestore(user.uid);
        if (!cancelled) {
          setDraft(
            saved ?? createInitialOnboardingDraft(user.displayName)
          );
        }
      } catch {
        if (!cancelled) {
          setDraft(createInitialOnboardingDraft(user.displayName));
        }
      } finally {
        if (!cancelled) setLoadingDraft(false);
      }
    };
    void init();

    return () => {
      cancelled = true;
    };
  }, [authLoading, router, user]);

  if (authLoading || loadingDraft || !user || !draft) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F9FC] px-4">
        <Loader2 className="h-6 w-6 animate-spin text-[#007A38]" />
        <p className="mt-3 text-sm font-medium text-[#041335]">
          Preparing your personalized setup...
        </p>
      </div>
    );
  }

  const currentStep = draft.currentStep;

  const validateCurrentStep = (): string | null => {
    if (currentStep === 1 && !draft.displayName.trim()) {
      return "Please enter your name before continuing.";
    }
    if (currentStep === 3) {
      if (draft.accounts.length === 0) {
        return "Add at least one bank account so FinGuard can calculate your Safe-to-Spend balance.";
      }
      for (const acc of draft.accounts) {
        if (!acc.bankName.trim() || !acc.nickname.trim()) {
          return "Every bank account requires a bank name and nickname.";
        }
        if (!/^\d{4}$/.test(acc.lastFourDigits)) {
          return `Enter exactly 4 digits for ${acc.nickname}'s account ending (e.g., 4821).`;
        }
        if (
          acc.hasDebitCard &&
          acc.debitCardLastFour &&
          !/^\d{4}$/.test(acc.debitCardLastFour)
        ) {
          return `Enter 4 digits for ${acc.nickname}'s debit card ending.`;
        }
      }
      if (!draft.accounts.some((a) => a.isPrimarySalary)) {
        return "Mark one bank account as your Primary Salary Account.";
      }
    }
    if (currentStep === 5) {
      for (const cc of draft.creditCards) {
        if (!/^\d{4}$/.test(cc.lastFourDigits)) {
          return `Enter exactly 4 digits for ${cc.issuerName} card ending.`;
        }
      }
    }
    return null;
  };

  const goToStep = async (nextStep: number) => {
    setStatusBanner(null);
    if (nextStep > currentStep) {
      const err = validateCurrentStep();
      if (err) {
        setStatusBanner({ tone: "error", text: err });
        return;
      }
    }

    const updated: OnboardingDraft = {
      ...draft,
      currentStep: Math.min(7, Math.max(1, nextStep)),
    };
    setDraft(updated);

    // Auto-persist progress in the background so refresh resumes seamlessly
    try {
      await saveOnboardingDraftToFirestore(user.uid, updated, {
        email: user.email,
        photoURL: user.photoURL,
      });
    } catch {
      // Non-blocking background save
    }
  };

  const handleSaveAndContinueLater = async () => {
    setStatusBanner(null);
    setSavingLater(true);
    try {
      await saveOnboardingDraftToFirestore(user.uid, draft, {
        email: user.email,
        photoURL: user.photoURL,
      });
      setStatusBanner({
        tone: "success",
        text: `Progress saved at Step ${currentStep} of 7. You can safely close this page and resume anytime.`,
      });
    } catch {
      setStatusBanner({
        tone: "error",
        text: "Could not save progress to Firestore. Check your connection and Firestore security rules.",
      });
    } finally {
      setSavingLater(false);
    }
  };

  const handleFinishSetup = async () => {
    setStatusBanner(null);
    const parsed = onboardingDraftSchema.safeParse(draft);
    if (!parsed.success) {
      setStatusBanner({
        tone: "error",
        text:
          parsed.error.issues[0]?.message ??
          "Please review your entries before finishing setup.",
      });
      return;
    }

    setFinishing(true);
    try {
      await commitCompletedOnboardingToFirestore(user.uid, parsed.data, {
        email: user.email,
        photoURL: user.photoURL,
      });
      await refreshOnboardingStatus();
      router.push("/dashboard");
    } catch {
      setStatusBanner({
        tone: "error",
        text: "Unable to save your financial workspace to Firestore. Please retry.",
      });
      setFinishing(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] pb-16">
      {/* Top Bar */}
      <header className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href="/">
            <FinGuardLogo />
          </Link>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs text-[#64748B]">
              {user.email ?? user.displayName}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={savingLater || finishing}
              onClick={() => void handleSaveAndContinueLater()}
            >
              {savingLater ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <BookmarkCheck className="h-3.5 w-3.5 text-[#007A38]" />
              )}
              <span>Save &amp; Continue Later</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto mt-8 max-w-4xl px-4 sm:px-6">
        {/* 7-Step Progress Indicator */}
        <nav aria-label="Onboarding Progress" className="mb-8">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B] mb-2.5">
            <span>
              Step {currentStep} of 7 —{" "}
              <strong className="text-[#041335]">
                {STEP_TITLES[currentStep - 1]?.short}
              </strong>
            </span>
            <span className="font-mono-tabular">
              {Math.round((currentStep / 7) * 100)}% complete
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {STEP_TITLES.map((item) => {
              const done = item.step < currentStep;
              const active = item.step === currentStep;
              return (
                <button
                  key={item.step}
                  type="button"
                  onClick={() => {
                    if (item.step <= currentStep) {
                      void goToStep(item.step);
                    }
                  }}
                  disabled={item.step > currentStep}
                  className={cn(
                    "group flex flex-col items-start gap-1.5 text-left disabled:cursor-default cursor-pointer"
                  )}
                >
                  <span
                    className={cn(
                      "h-2 w-full rounded-full transition-colors",
                      done
                        ? "bg-[#00B44C]"
                        : active
                          ? "bg-[#041335]"
                          : "bg-slate-200"
                    )}
                  />
                  <span
                    className={cn(
                      "hidden md:inline-flex items-center gap-1 text-[11px] font-medium truncate max-w-full",
                      active
                        ? "text-[#041335] font-semibold"
                        : done
                          ? "text-[#007A38]"
                          : "text-slate-400"
                    )}
                  >
                    {done && <Check className="h-3 w-3 shrink-0" />}
                    <span className="truncate">{item.short}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        {statusBanner && (
          <div
            role="status"
            className={cn(
              "mb-6 rounded-xl border px-4 py-3 text-xs font-medium",
              statusBanner.tone === "success"
                ? "border-[#00B44C]/35 bg-[#00B44C]/10 text-[#007A38]"
                : "border-red-200 bg-red-50 text-red-800"
            )}
          >
            {statusBanner.text}
          </div>
        )}

        {/* Active Step Card */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-[0_16px_40px_-24px_rgba(4,19,53,0.10)]">
          {currentStep === 1 && (
            <Step1AboutYou
              draft={draft}
              onChange={(updater) =>
                setDraft((prev) => (prev ? updater(prev) : prev))
              }
            />
          )}
          {currentStep === 2 && (
            <Step2Income
              draft={draft}
              onChange={(updater) =>
                setDraft((prev) => (prev ? updater(prev) : prev))
              }
            />
          )}
          {currentStep === 3 && (
            <Step3BankAccounts
              draft={draft}
              onChange={(updater) =>
                setDraft((prev) => (prev ? updater(prev) : prev))
              }
            />
          )}
          {currentStep === 4 && (
            <Step4MonthlyExpenses
              draft={draft}
              onChange={(updater) =>
                setDraft((prev) => (prev ? updater(prev) : prev))
              }
            />
          )}
          {currentStep === 5 && (
            <Step5CardsAndLoans
              draft={draft}
              onChange={(updater) =>
                setDraft((prev) => (prev ? updater(prev) : prev))
              }
            />
          )}
          {currentStep === 6 && (
            <Step6SavingsAndGoals
              draft={draft}
              onChange={(updater) =>
                setDraft((prev) => (prev ? updater(prev) : prev))
              }
            />
          )}
          {currentStep === 7 && (
            <Step7FinancialSummary
              draft={draft}
              onJumpToStep={(s) => void goToStep(s)}
            />
          )}

          {/* Step Navigation Footer */}
          <div className="mt-8 flex items-center justify-between border-t border-slate-100 pt-6">
            <Button
              type="button"
              variant="outline"
              disabled={currentStep === 1 || finishing}
              onClick={() => void goToStep(currentStep - 1)}
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Previous</span>
            </Button>

            {currentStep < 7 ? (
              <Button
                type="button"
                variant="navy"
                onClick={() => void goToStep(currentStep + 1)}
              >
                <span>Next Step</span>
                <ArrowRight className="h-4 w-4 text-[#00B44C]" />
              </Button>
            ) : (
              <Button
                type="button"
                variant="default"
                size="lg"
                disabled={finishing}
                onClick={() => void handleFinishSetup()}
              >
                {finishing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Saving Your Workspace...</span>
                  </>
                ) : (
                  <>
                    <span>Finish Setup</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
