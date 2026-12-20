"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowLeftRight,
  Bot,
  Calculator,
  CalendarClock,
  Inbox,
  Landmark,
  LayoutDashboard,
  Link2,
  Lock,
  LogOut,
  PiggyBank,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  User,
} from "lucide-react";
import { FinGuardLogo } from "@/components/brand/finguard-logo";
import type { AuthProfile } from "@/features/auth/auth-context";
import { cn } from "@/lib/utils";

export type ActiveNavSection =
  | "overview"
  | "accounts"
  | "transactions"
  | "inbox"
  | "connections"
  | "security"
  | "budget"
  | "bills"
  | "savings-goals"
  | "ai-advisor"
  | "settings";

interface SidebarNavProps {
  activeSection: ActiveNavSection;
  onSelectSection: (section: ActiveNavSection) => void;
  onOpenBudgetEditor?: () => void;
  onNavigateComplete?: () => void;
  workspaceMode?: "demo" | "personal";
  userProfile?: AuthProfile | null;
  onSignOut?: () => void;
}

interface ActiveNavItem {
  id: ActiveNavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  badgeTone?: "emerald" | "ai";
  actionType?: "scroll" | "modal" | "route";
  href?: string;
  personalOnly?: boolean;
}

interface DisabledRoadmapItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  phaseNote: string;
}

const ACTIVE_ITEMS: ActiveNavItem[] = [
  {
    id: "overview",
    label: "Overview",
    icon: LayoutDashboard,
    href: "/dashboard",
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
    badge: "Import",
    badgeTone: "emerald",
    actionType: "route",
    href: "/transactions",
  },
  {
    id: "inbox",
    label: "Financial Inbox",
    icon: Inbox,
    badge: "New",
    badgeTone: "emerald",
    actionType: "route",
    href: "/inbox",
  },
  {
    id: "connections",
    label: "Connections",
    icon: Link2,
    badge: "Sync",
    badgeTone: "emerald",
    actionType: "route",
    href: "/connections",
  },
  {
    id: "security",
    label: "FinGuard Shield",
    icon: ShieldAlert,
    badge: "Shield",
    badgeTone: "ai",
    actionType: "route",
    href: "/security",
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
    id: "savings-goals",
    label: "Savings Goals",
    icon: PiggyBank,
    personalOnly: true,
  },
  {
    id: "ai-advisor",
    label: "AI Advisor",
    icon: Bot,
    badge: "Gemini",
    badgeTone: "ai",
  },
  {
    id: "settings",
    label: "Settings",
    icon: Settings,
    actionType: "route",
    href: "/settings",
    personalOnly: true,
  },
];

const UPCOMING_ITEMS_PERSONAL: DisabledRoadmapItem[] = [
  {
    id: "purchase-simulator",
    label: "Purchase Simulator",
    icon: Calculator,
    phaseNote: "Dedicated upfront vs EMI simulator scheduled for Phase 4",
  },
];

const UPCOMING_ITEMS_DEMO: DisabledRoadmapItem[] = [
  {
    id: "savings-goals",
    label: "Savings Goals",
    icon: PiggyBank,
    phaseNote: "Available in authenticated personal workspaces",
  },
  ...UPCOMING_ITEMS_PERSONAL,
  {
    id: "settings",
    label: "Settings",
    icon: Settings,
    phaseNote: "Available in authenticated personal workspaces",
  },
];

export function SidebarNav({
  activeSection,
  onSelectSection,
  onOpenBudgetEditor,
  onNavigateComplete,
  workspaceMode = "demo",
  userProfile,
  onSignOut,
}: SidebarNavProps) {
  const router = useRouter();

  const visibleActiveItems = ACTIVE_ITEMS.filter(
    (item) => !item.personalOnly || workspaceMode === "personal"
  );
  const upcomingItems =
    workspaceMode === "personal"
      ? UPCOMING_ITEMS_PERSONAL
      : UPCOMING_ITEMS_DEMO;

  const handleItemClick = (item: ActiveNavItem) => {
    if (item.actionType === "route" && item.href) {
      onSelectSection(item.id);
      const resolvedHref =
        workspaceMode === "demo" &&
        (item.id === "transactions" ||
          item.id === "inbox" ||
          item.id === "connections" ||
          item.id === "security")
          ? `/demo${item.href}`
          : item.href;
      router.push(resolvedHref);
      onNavigateComplete?.();
      return;
    }

    if (item.actionType === "modal" && onOpenBudgetEditor) {
      onOpenBudgetEditor();
      onNavigateComplete?.();
      return;
    }

    // If currently on a dedicated sub-route (/settings, /transactions, /inbox, /security), navigate back to the overview route
    if (
      activeSection === "settings" ||
      activeSection === "transactions" ||
      activeSection === "inbox" ||
      activeSection === "connections" ||
      activeSection === "security"
    ) {
      const baseHref = workspaceMode === "personal" ? "/dashboard" : "/demo";
      const hash = item.id === "overview" ? "" : `#section-${item.id}`;
      router.push(`${baseHref}${hash}`);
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
            Back to Home
          </Link>
        </div>

        <nav className="px-3 py-4 space-y-6" aria-label="Workspace Navigation">
          <div>
            <p className="px-2.5 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Financial Guardian
            </p>
            <ul className="space-y-0.5">
              {visibleActiveItems.map((item) => {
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
                          ? "bg-[#00B44C]/10 text-[#041335] ring-1 ring-inset ring-[#007A38]/20"
                          : "text-slate-600 hover:bg-slate-50 hover:text-[#041335]"
                      )}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon
                          className={cn(
                            "h-4 w-4 shrink-0 transition-colors",
                            isActive
                              ? "text-[#007A38]"
                              : item.badgeTone === "ai"
                                ? "text-blue-600"
                                : "text-slate-400 group-hover:text-[#041335]"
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
                              : "bg-[#00B44C]/15 text-[#007A38]"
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
                Roadmap
              </span>
            </div>
            <ul className="space-y-0.5">
              {upcomingItems.map((item) => {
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
                        Soon
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </nav>
      </div>

      {/* Bottom Profile or Demo Disclosure */}
      <div className="border-t border-slate-200/80 p-4">
        {workspaceMode === "personal" && userProfile ? (
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              {userProfile.photoURL ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={userProfile.photoURL}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-slate-200"
                />
              ) : (
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F7F9FC] text-[#007A38] ring-1 ring-slate-200">
                  <User className="h-4 w-4" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-[#041335]">
                  {userProfile.displayName}
                </p>
                {userProfile.email && (
                  <p className="truncate text-[11px] text-[#64748B]">
                    {userProfile.email}
                  </p>
                )}
              </div>
            </div>

            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-[#F7F9FC] px-3 py-1.5 text-xs font-medium text-[#041335] transition-colors hover:bg-slate-200/70 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5 text-[#64748B]" />
                <span>Sign out</span>
              </button>
            )}
          </div>
        ) : (
          <div className="rounded-lg border border-amber-200/80 bg-amber-50/60 p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-900">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              Simulated Demo Mode
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-amber-800/90">
              Synthetic Indian evaluation data (Oct–Dec 2026). Virtual
              reservations do not block real bank funds.
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}
