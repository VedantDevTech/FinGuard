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
  const px = size === "sm" ? 28 : size === "lg" ? 40 : 32;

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
          <span
            className={cn(
              "text-[15.5px] font-semibold tracking-[-0.02em] leading-none",
              theme === "dark" ? "text-white" : "text-[#041335]"
            )}
          >
            FinGuard AI
          </span>
          {showTagline && (
            <span
              className={cn(
                "mt-1 text-[11px] font-medium leading-none",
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
