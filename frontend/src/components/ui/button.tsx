import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-200 disabled:pointer-events-none disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none [&_svg]:pointer-events-none [&_svg]:size-4 shrink-0 cursor-pointer active:scale-[0.97]",
  {
    variants: {
      variant: {
        default:
          "bg-gradient-to-r from-[oklch(0.68_0.19_40)] to-[oklch(0.62_0.2_35)] text-white shadow-lg shadow-[oklch(0.68_0.19_40/0.2)] hover:shadow-[oklch(0.68_0.19_40/0.35)] hover:brightness-110",
        destructive:
          "bg-destructive text-white shadow-lg shadow-[oklch(0.58_0.19_25/0.2)] hover:bg-destructive/90 hover:shadow-[oklch(0.58_0.19_25/0.35)]",
        outline:
          "border border-[oklch(0.68_0.19_40/0.5)] bg-transparent text-[var(--orange)] hover:bg-[oklch(0.68_0.19_40/0.1)] hover:border-[oklch(0.68_0.19_40/0.7)]",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost:
          "hover:bg-[oklch(0.25_0.02_260/0.5)] hover:text-foreground",
        success:
          "bg-[oklch(0.55_0.15_155)] text-white shadow-lg shadow-[oklch(0.55_0.15_155/0.2)] hover:bg-[oklch(0.6_0.15_155)] hover:shadow-[oklch(0.55_0.15_155/0.35)]",
        glow:
          "bg-transparent border border-[oklch(0.68_0.19_40/0.4)] text-[var(--orange)] hover:bg-[oklch(0.68_0.19_40/0.1)] hover:border-[oklch(0.68_0.19_40/0.7)] hover:shadow-[0_0_20px_oklch(0.68_0.19_40/0.2)]",
      },
      size: {
        default: "h-10 px-5 py-2",
        sm: "h-8 rounded-lg px-3.5 text-xs",
        lg: "h-12 rounded-xl px-8 text-base",
        icon: "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant,
  size,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants>) {
  return (
    <button
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
