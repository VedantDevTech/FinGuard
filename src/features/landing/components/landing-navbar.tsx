"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, LogOut, Menu, User, X } from "lucide-react";
import { FinGuardLogo } from "@/components/brand/finguard-logo";
import { useAuth } from "@/features/auth/auth-context";
import { cn } from "@/lib/utils";

const NAV_LINKS = [
  { label: "Features", href: "#features" },
  { label: "AI Advisor", href: "#ai-advisor" },
  { label: "Security", href: "#security" },
  { label: "About", href: "#about" },
];

export function LandingNavbar() {
  const { user, signOutUser } = useAuth();
  const dashboardHref = user?.emailVerified ? "/dashboard" : "/verify-email";
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={cn(
        "sticky top-0 z-50 w-full transition-all duration-200",
        scrolled
          ? "border-b border-slate-200/75 bg-white/85 backdrop-blur-md"
          : "border-b border-transparent bg-white/70 backdrop-blur-xs"
      )}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          aria-label="FinGuard AI Home"
          className="shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007A38]/40"
        >
          <FinGuardLogo size="md" />
        </Link>

        {/* Center Navigation */}
        <nav
          aria-label="Primary Navigation"
          className="hidden lg:flex items-center gap-7"
        >
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="whitespace-nowrap text-[14px] font-medium text-[#334155] transition-colors hover:text-[#041335] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007A38]/40 rounded-md px-1 py-0.5"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Right Actions */}
        <div className="hidden lg:flex items-center gap-3 shrink-0">
          {user ? (
            <>
              <div
                title={user.email ?? user.displayName}
                className="inline-flex items-center gap-2 rounded-full bg-[#F7F9FC] px-3 py-1.5 text-xs font-medium text-[#041335]"
              >
                {user.photoURL ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.photoURL}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-5 w-5 rounded-full object-cover"
                  />
                ) : (
                  <User className="h-3.5 w-3.5 text-[#007A38]" />
                )}
                <span className="max-w-[140px] truncate">{user.displayName}</span>
              </div>
              <Link
                href={dashboardHref}
                className="group inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#041335] px-4 text-[13.5px] font-medium text-white transition-all hover:bg-[#0a2158]"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="h-3.5 w-3.5 text-[#00B44C] transition-transform group-hover:translate-x-0.5" />
              </Link>
              <button
                type="button"
                onClick={() => void signOutUser()}
                title="Sign out"
                aria-label="Sign out"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-[#F7F9FC] hover:text-[#041335] cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                data-testid="nav-signin-link"
                className="inline-flex h-9 items-center justify-center rounded-lg px-3.5 text-[14px] font-medium text-[#334155] transition-colors hover:text-[#041335] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007A38]/40"
              >
                Sign In
              </Link>
              <Link
                href="/signup"
                data-testid="nav-get-started-link"
                className="inline-flex h-9 items-center justify-center rounded-lg bg-[#041335] px-4 text-[13.5px] font-medium text-white shadow-2xs transition-all hover:bg-[#0a2158] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007A38]/40"
              >
                Get Started
              </Link>
            </>
          )}
        </div>

        {/* Mobile & Tablet Menu Button */}
        <div className="flex items-center gap-2 lg:hidden">
          {user ? (
            <Link
              href={dashboardHref}
              className="hidden sm:inline-flex h-9 items-center justify-center rounded-lg bg-[#041335] px-3.5 text-xs font-medium text-white"
            >
              Open Dashboard
            </Link>
          ) : (
            <Link
              href="/login"
              className="hidden sm:inline-flex h-9 items-center justify-center rounded-lg px-3 text-xs font-medium text-[#334155] hover:text-[#041335]"
            >
              Sign In
            </Link>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-expanded={mobileOpen}
            aria-label={
              mobileOpen ? "Close navigation menu" : "Open navigation menu"
            }
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#041335] hover:bg-[#F7F9FC] cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Navigation Sheet */}
      {mobileOpen && (
        <div className="border-t border-slate-200/80 bg-white px-4 pt-3 pb-6 shadow-lg lg:hidden">
          <nav className="flex flex-col space-y-1" aria-label="Mobile Navigation">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#041335] hover:bg-[#F7F9FC]"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-4">
            {user ? (
              <>
                <div className="flex items-center justify-between px-3 py-1.5 text-xs text-[#64748B]">
                  <span>Signed in as {user.displayName}</span>
                  <button
                    type="button"
                    onClick={() => {
                      void signOutUser();
                      setMobileOpen(false);
                    }}
                    className="font-medium text-[#041335]"
                  >
                    Sign out
                  </button>
                </div>
                <Link
                  href={dashboardHref}
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex h-10 items-center justify-center rounded-lg bg-[#041335] px-4 text-sm font-medium text-white"
                >
                  Open Dashboard
                </Link>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex h-10 items-center justify-center rounded-lg bg-[#F7F9FC] px-3 text-sm font-medium text-[#041335]"
                >
                  Sign In
                </Link>
                <Link
                  href="/signup"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex h-10 items-center justify-center rounded-lg bg-[#041335] px-3 text-sm font-medium text-white"
                >
                  Get Started
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
