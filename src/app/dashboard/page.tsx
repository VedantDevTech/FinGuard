import type { Metadata } from "next";
import { PersonalizedDashboardView } from "@/features/dashboard/components/personalized-dashboard-view";

export const metadata: Metadata = {
  title: "Personal Financial Dashboard",
  description:
    "Your private Safe-to-Spend financial workspace synced securely with Firestore.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function DashboardPage() {
  return <PersonalizedDashboardView />;
}
