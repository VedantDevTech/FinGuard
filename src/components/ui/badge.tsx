import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset transition-colors",
  {
    variants: {
      variant: {
        emerald: "bg-emerald-50 text-emerald-800 ring-emerald-600/20",
        navy: "bg-slate-100 text-slate-800 ring-slate-300/70",
        ai: "bg-blue-50 text-blue-700 ring-blue-600/20",
        amber: "bg-amber-50 text-amber-800 ring-amber-600/25",
        red: "bg-red-50 text-red-700 ring-red-600/20",
        muted: "bg-slate-50 text-slate-500 ring-slate-200",
      },
    },
    defaultVariants: {
      variant: "navy",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
