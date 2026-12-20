"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  LogOut,
  Menu,
  Plus,
  RotateCcw,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { FinGuardLogo } from "@/components/brand/finguard-logo";
import {
  SidebarNav,
  type ActiveNavSection,
} from "@/components/layout/sidebar-nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AuthProfile } from "@/features/auth/auth-context";
import { NotificationBellCenter } from "@/features/notifications/components/notification-bell-center";

interface AppShellProps {
  children: React.ReactNode;
  userDisplayName: string;
  city: string;
  activeCycleLabel: string;
  healthStatus?: "healthy" | "caution" | "shortfall";
  healthLabel?: string;
  onOpenAddTransaction?: () => void;
  onOpenBudgetEditor?: () => void;
  onResetDemo?: () => void;
  workspaceMode?: "demo" | "personal";
  initialSection?: ActiveNavSection;
  userProfile?: AuthProfile | null;
  onSignOut?: () => void;
}

export function AppShell({
  children,
  userDisplayName,
  city,
  activeCycleLabel,
  healthStatus = "healthy",
  healthLabel = "Protected & Balanced",
  onOpenAddTransaction,
  onOpenBudgetEditor,
  onResetDemo,
  workspaceMode = "demo",
  initialSection = "overview",
  userProfile,
  onSignOut,
}: AppShellProps) {
  const [activeSection, setActiveSection] =
    useState<ActiveNavSection>(initialSection);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [justReset, setJustReset] = useState(false);

  const handleReset = () => {
    onResetDemo?.();
    setJustReset(true);
    window.setTimeout(() => setJustReset(false), 2200);
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#041335]">
      {/* Desktop Fixed Sidebar */}
      <div className="hidden lg:fixed lg:inset-y-0 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-slate-200/90">
        <SidebarNav
          activeSection={activeSection}
          onSelectSection={setActiveSection}
          onOpenBudgetEditor={onOpenBudgetEditor}
          workspaceMode={workspaceMode}
          userProfile={userProfile}
          onSignOut={onSignOut}
        />
      </div>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-[#041335]/40 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] border-r border-slate-200 bg-white shadow-xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-3 top-4 rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
              aria-label="Close navigation menu"
            >
              <X className="h-4 w-4" />
            </button>
            <SidebarNav
              activeSection={activeSection}
              onSelectSection={setActiveSection}
              onOpenBudgetEditor={onOpenBudgetEditor}
              onNavigateComplete={() => setMobileMenuOpen(false)}
              workspaceMode={workspaceMode}
              userProfile={userProfile}
              onSignOut={onSignOut}
            />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="lg:pl-64 overflow-x-clip">
        <header className="sticky top-0 z-20 border-b border-slate-200/90 bg-white/95 backdrop-blur-xs">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="inline-flex shrink-0 items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-4 w-4" />
              </button>

              <div className="shrink-0 lg:hidden">
                <FinGuardLogo compact />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="truncate text-sm sm:text-base font-semibold tracking-tight text-[#041335]">
                    {userDisplayName}
                  </h1>
                  <Badge
                    variant="emerald"
                    className="hidden md:inline-flex shrink-0"
                  >
                    <ShieldCheck className="h-3 w-3" />
                    {activeCycleLabel} Cycle
                  </Badge>
                  <Badge
                    variant={
                      healthStatus === "shortfall"
                        ? "red"
                        : healthStatus === "caution"
                          ? "amber"
                          : "muted"
                    }
                    className="hidden xl:inline-flex shrink-0"
                  >
                    {healthLabel}
                  </Badge>
                </div>
                <p className="hidden sm:block truncate text-xs text-slate-500">
                  {workspaceMode === "personal"
                    ? `${city || "Personal Workspace"} · Firestore Synced · Manual Ledger`
                    : `${city} · Synthetic Demo Ledger · Persisted Locally`}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <NotificationBellCenter workspaceMode={workspaceMode} />

              {workspaceMode === "demo" && onResetDemo && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleReset}
                  aria-label="Reset Demo Data"
                  title="Restore initial ₹1,50,000 balance and ₹20,000 Safe-to-Spend demo baseline"
                  className="px-2 sm:px-2.5"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
                  <span className="hidden md:inline">
                    {justReset ? "Baseline Restored" : "Reset Demo Data"}
                  </span>
                  <span className="hidden sm:inline md:hidden">
                    {justReset ? "Reset!" : "Reset"}
                  </span>
                </Button>
              )}

              {workspaceMode === "personal" && (
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="px-2 sm:px-2.5"
                >
                  <Link href="/settings" aria-label="Settings">
                    <Settings className="h-3.5 w-3.5 text-[#64748B]" />
                    <span className="hidden md:inline">Settings</span>
                  </Link>
                </Button>
              )}

              {onOpenBudgetEditor && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onOpenBudgetEditor}
                  aria-label="Edit Salary and Budget"
                  className="px-2 sm:px-2.5"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#007A38]" />
                  <span className="hidden sm:inline">Salary &amp; Budget</span>
                </Button>
              )}

              {onOpenAddTransaction && (
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  onClick={onOpenAddTransaction}
                  className="px-2.5 sm:px-3"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Add Transaction</span>
                  <span className="sm:hidden">Add</span>
                </Button>
              )}

              {workspaceMode === "personal" && onSignOut && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onSignOut}
                  aria-label="Sign out"
                  title="Sign out"
                  className="px-2 lg:hidden"
                >
                  <LogOut className="h-4 w-4 text-[#64748B]" />
                </Button>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
