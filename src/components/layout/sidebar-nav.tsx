"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowLeftRight,
  Bot,
  Calculator,
  CalendarClock,
  Landmark,
  LayoutDashboard,
  Lock,
  PiggyBank,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
} from "lucide-react";
import { FinGuardLogo } from "@/components/brand/finguard-logo";
import { cn } from "@/lib/utils";

export type ActiveNavSection =
  | "overview"
  | "accounts"
  | "transactions"
  | "budget"
  | "bills"
  | "ai-advisor";

interface SidebarNavProps {
  activeSection: ActiveNavSection;
  onSelectSection: (section: ActiveNavSection) => void;
  onOpenBudgetEditor: () => void;
  onNavigateComplete?: () => void;
}

interface ActiveNavItem {
  id: ActiveNavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  badgeTone?: "emerald" | "ai";
  actionType?: "scroll" | "modal";
}

interface DisabledRoadmapItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  phaseNote: string;
}

const ACTIVE_PHASE_1_ITEMS: ActiveNavItem[] = [
  {
    id: "overview",
    label: "Overview",
    icon: LayoutDashboard,
  },
  {
    id: "accounts",
    label: "Accounts & Cards",
    icon: Landmark,
  },
  {
    id: "transactions",
    label: "Transactions",
    icon: ArrowLeftRight,
  },
  {
    id: "budget",
    label: "Budget & Salary",
    icon: SlidersHorizontal,
    badge: "Edit",
    badgeTone: "emerald",
    actionType: "modal",
  },
  {
    id: "bills",
    label: "Bills & EMIs",
    icon: CalendarClock,
  },
  {
    id: "ai-advisor",
    label: "AI Advisor",
    icon: Bot,
    badge: "Gemini",
    badgeTone: "ai",
  },
];

const UPCOMING_PHASE_2_ITEMS: DisabledRoadmapItem[] = [
  {
    id: "savings-goals",
    label: "Savings Goals",
    icon: PiggyBank,
    phaseNote: "Dedicated multi-goal vaults & projections arriving in Phase 2",
  },
  {
    id: "fraud-security",
    label: "Fraud & Security",
    icon: ShieldAlert,
    phaseNote: "Deep anomaly workbench arriving in Phase 2 (alerts live on Overview)",
  },
  {
    id: "purchase-simulator",
    label: "Purchase Simulator",
    icon: Calculator,
    phaseNote: "Upfront vs EMI what-if simulator arriving in Phase 2",
  },
  {
    id: "settings",
    label: "Settings",
    icon: Settings,
    phaseNote: "Language (EN/HI/MR), AA consents & profile preferences in Phase 2",
  },
];

export function SidebarNav({
  activeSection,
  onSelectSection,
  onOpenBudgetEditor,
  onNavigateComplete,
}: SidebarNavProps) {
  const handleItemClick = (item: ActiveNavItem) => {
    if (item.actionType === "modal") {
      onOpenBudgetEditor();
      onNavigateComplete?.();
      return;
    }
    onSelectSection(item.id);
    const targetId =
      item.id === "overview" ? "section-overview" : `section-${item.id}`;
    const el = document.getElementById(targetId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    onNavigateComplete?.();
  };

  return (
    <aside className="flex h-full flex-col justify-between bg-white">
      <div>
        <div className="flex h-16 items-center justify-between border-b border-slate-200/80 px-5">
          <Link href="/" className="hover:opacity-90 transition-opacity">
            <FinGuardLogo showTagline />
          </Link>
        </div>

        <div className="px-3 pt-3">
          <Link
            href="/"
            className="inline-flex w-full items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-[#64748B] transition-colors hover:bg-slate-50 hover:text-[#041335]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Product Home
          </Link>
        </div>

        <nav className="px-3 py-4 space-y-6" aria-label="Primary Navigation">
          <div>
            <p className="px-2.5 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Financial Guardian
            </p>
            <ul className="space-y-0.5">
              {ACTIVE_PHASE_1_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleItemClick(item)}
                      className={cn(
                        "group flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors cursor-pointer",
                        isActive
                          ? "bg-emerald-50/90 text-emerald-900 ring-1 ring-inset ring-emerald-600/20"
                          : "text-slate-600 hover:bg-slate-50 hover:text-[#0B1528]"
                      )}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon
                          className={cn(
                            "h-4 w-4 shrink-0 transition-colors",
                            isActive
                              ? "text-emerald-700"
                              : item.badgeTone === "ai"
                                ? "text-blue-600"
                                : "text-slate-400 group-hover:text-slate-700"
                          )}
                        />
                        <span>{item.label}</span>
                      </span>

                      {item.badge && (
                        <span
                          className={cn(
                            "rounded px-1.5 py-0.5 text-[10px] font-semibold",
                            item.badgeTone === "ai"
                              ? "bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-600/20"
                              : "bg-emerald-100/70 text-emerald-800"
                          )}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          <div>
            <div className="flex items-center justify-between px-2.5 pb-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Planned Modules
              </p>
              <span className="text-[10px] font-medium text-slate-400">
                Phase 2
              </span>
            </div>
            <ul className="space-y-0.5">
              {UPCOMING_PHASE_2_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      title={item.phaseNote}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium text-slate-400 opacity-75 cursor-not-allowed"
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4 shrink-0 text-slate-300" />
                        <span>{item.label}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                        <Lock className="h-2.5 w-2.5" />
                        Phase 2
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </nav>
      </div>

      <div className="border-t border-slate-200/80 p-4">
        <div className="rounded-lg border border-amber-200/80 bg-amber-50/60 p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-900">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            Simulated Banking Sandbox
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-amber-800/90">
            Accounts use synthetic Indian data (Oct–Dec 2026). No real bank credentials are connected; virtual reservations do not block bank funds.
          </p>
        </div>
      </div>
    </aside>
  );
}
