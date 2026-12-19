import type { Metadata } from "next";
import { DashboardView } from "@/features/dashboard/components/dashboard-view";

export const metadata: Metadata = {
  title: "Financial Dashboard",
  description:
    "Interactive Safe-to-Spend dashboard, multi-bank ledger, reserved obligations, and Gemini AI financial insights.",
};

export default function DashboardPage() {
  return <DashboardView />;
}
