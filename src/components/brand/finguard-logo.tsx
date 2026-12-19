import React from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";

interface FinGuardLogoProps {
  className?: string;
  showTagline?: boolean;
  compact?: boolean;
  size?: "sm" | "md" | "lg";
  theme?: "light" | "dark";
}

export function FinGuardLogo({
  className,
  showTagline = false,
  compact = false,
  size = "md",
  theme = "light",
}: FinGuardLogoProps) {
  const px = size === "sm" ? 28 : size === "lg" ? 44 : 34;

  return (
    <div
      className={cn("inline-flex items-center gap-2.5 select-none", className)}
    >
      <div
        className={cn(
          "relative flex shrink-0 items-center justify-center",
          theme === "dark" &&
            "rounded-lg bg-white/95 p-1 shadow-xs ring-1 ring-white/20"
        )}
      >
        <Image
          src="/finguard-logo.png"
          alt="FinGuard AI shield logo"
          width={px}
          height={px}
          unoptimized
          priority
          className="object-contain"
        />
      </div>

      {!compact && (
        <div className="flex flex-col">
          <div className="flex items-center gap-1.5 leading-none">
            <span
              className={cn(
                "text-[15px] font-semibold tracking-tight",
                theme === "dark" ? "text-white" : "text-[#041335]"
              )}
            >
              FinGuard
            </span>
            <span
              className={cn(
                "rounded px-1.5 py-0.5 text-[10px] font-semibold tracking-wide ring-1 ring-inset",
                theme === "dark"
                  ? "bg-[#00B44C]/20 text-[#34D399] ring-[#00B44C]/40"
                  : "bg-[#00B44C]/10 text-[#007A38] ring-[#007A38]/25"
              )}
            >
              AI
            </span>
          </div>
          {showTagline && (
            <span
              className={cn(
                "mt-0.5 text-[11px] font-medium",
                theme === "dark" ? "text-slate-300" : "text-[#64748B]"
              )}
            >
              Know what you can truly afford.
            </span>
          )}
        </div>
      )}
    </div>
  );
}
