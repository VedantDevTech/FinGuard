import type { Metadata } from "next";
import { DashboardView } from "@/features/dashboard/components/dashboard-view";

export const metadata: Metadata = {
  title: "Interactive Evaluation Environment",
  description: "FinGuard AI interactive financial evaluation environment.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function DemoEvaluationPage() {
  return <DashboardView />;
}
