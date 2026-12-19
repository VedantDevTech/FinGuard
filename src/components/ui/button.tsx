import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "bg-[#059669] text-white shadow-xs hover:bg-[#047857] active:bg-[#065f46]",
        navy:
          "bg-[#0B1528] text-white shadow-xs hover:bg-[#162442] active:bg-[#0B1528]",
        ai:
          "bg-[#2563EB] text-white shadow-xs hover:bg-[#1D4ED8] active:bg-[#1E40AF]",
        outline:
          "border border-slate-200 bg-white text-[#0B1528] shadow-2xs hover:bg-slate-50 hover:border-slate-300",
        subtle:
          "bg-slate-100 text-slate-700 hover:bg-slate-200/80",
        ghost:
          "text-slate-600 hover:bg-slate-100 hover:text-[#0B1528]",
        danger:
          "bg-red-600 text-white shadow-xs hover:bg-red-700",
      },
      size: {
        default: "h-9 px-3.5 py-2",
        sm: "h-8 rounded-md px-2.5 text-xs",
        lg: "h-10 rounded-lg px-5 text-sm",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
export { buttonVariants };
