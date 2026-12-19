import Link from "next/link";
import { FinGuardLogo } from "@/components/brand/finguard-logo";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F8FA] px-4 text-center">
      <div className="max-w-md rounded-xl border border-slate-200 bg-white p-8 shadow-xs">
        <div className="flex justify-center">
          <FinGuardLogo showTagline />
        </div>
        <h1 className="mt-6 text-lg font-semibold text-[#041335]">
          Page Not Found
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
          This route does not exist or is scheduled for Phase 2 implementation.
          Explore the FinGuard AI product overview or open your interactive
          financial dashboard.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Link
            href="/"
            className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-xs font-medium text-[#041335] transition-colors hover:bg-slate-50"
          >
            Back to Home
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex h-9 items-center justify-center rounded-lg bg-[#007A38] px-4 text-xs font-medium text-white transition-colors hover:bg-[#041335]"
          >
            Open Live Dashboard →
          </Link>
        </div>
      </div>
    </div>
  );
}
