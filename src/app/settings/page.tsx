import type { Metadata } from "next";
import { SettingsView } from "@/features/settings/settings-view";

export const metadata: Metadata = {
  title: "Settings & Preferences",
  description:
    "Manage your FinGuard AI profile, bank accounts, cards, recurring commitments, and savings goals.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function SettingsPage() {
  return <SettingsView />;
}
