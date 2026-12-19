"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Menu, X } from "lucide-react";
import { FinGuardLogo } from "@/components/brand/finguard-logo";
import { cn } from "@/lib/utils";

const NAV_LINKS = [
  { label: "Features", href: "#features" },
  { label: "How it works", href: "#how-it-works" },
  { label: "AI Advisor", href: "#ai-advisor" },
  { label: "Security", href: "#security" },
  { label: "FAQ", href: "#faq" },
];

export function LandingNavbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={cn(
        "sticky top-0 z-50 w-full transition-all duration-200",
        scrolled
          ? "border-b border-slate-200/85 bg-white/88 backdrop-blur-md shadow-[0_1px_3px_rgba(4,19,53,0.04)]"
          : "border-b border-transparent bg-white/70 backdrop-blur-xs"
      )}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          aria-label="FinGuard AI Home"
          className="shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007A38]/40 rounded-lg"
        >
          <FinGuardLogo size="md" />
        </Link>

        {/* Center Desktop Links */}
        <nav
          aria-label="Landing Page Sections"
          className="hidden lg:flex items-center gap-1 xl:gap-2"
        >
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="whitespace-nowrap rounded-lg px-3 py-1.5 text-[13.5px] font-medium text-[#334155] transition-colors hover:bg-[#F6F8FA] hover:text-[#041335] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007A38]/40"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Right Desktop CTAs */}
        <div className="hidden lg:flex items-center gap-2.5 shrink-0">
          <Link
            href="/dashboard"
            className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-200/90 bg-white px-3.5 text-[13px] font-medium text-[#041335] transition-all hover:border-slate-300 hover:bg-[#F6F8FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007A38]/40"
          >
            Explore Demo
          </Link>
          <Link
            href="/dashboard"
            className="group inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#041335] px-4 text-[13px] font-medium text-white shadow-2xs transition-all hover:bg-[#0a2158] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007A38]/40"
          >
            <span>Get Started</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#00B44C] transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>

        {/* Mobile & Tablet Menu Controls */}
        <div className="flex items-center gap-2 lg:hidden">
          <Link
            href="/dashboard"
            className="hidden sm:inline-flex h-9 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-[#041335] hover:bg-[#F6F8FA]"
          >
            Explore Demo
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-[#041335] hover:bg-[#F6F8FA] cursor-pointer"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile & Tablet Navigation Sheet */}
      {mobileOpen && (
        <div className="border-t border-slate-200/90 bg-white px-4 pt-3 pb-5 shadow-lg lg:hidden">
          <nav className="flex flex-col space-y-1" aria-label="Mobile Navigation">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#041335] hover:bg-[#F6F8FA]"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-4">
            <Link
              href="/dashboard"
              onClick={() => setMobileOpen(false)}
              className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-[#041335] hover:bg-[#F6F8FA]"
            >
              Explore Demo
            </Link>
            <Link
              href="/dashboard"
              onClick={() => setMobileOpen(false)}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#041335] px-3 text-xs font-semibold text-white hover:bg-[#0a2158]"
            >
              <span>Get Started</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#00B44C]" />
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
