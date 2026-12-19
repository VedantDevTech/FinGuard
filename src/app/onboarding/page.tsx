import type { Metadata } from "next";
import { OnboardingWizard } from "@/features/onboarding/onboarding-wizard";

export const metadata: Metadata = {
  title: "Financial Setup",
  description:
    "Configure your income, bank accounts, monthly commitments, and virtual savings goals in FinGuard AI.",
};

export default function OnboardingPage() {
  return <OnboardingWizard />;
}
