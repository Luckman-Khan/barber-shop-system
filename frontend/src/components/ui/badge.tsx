import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center justify-center rounded-full border px-2.5 py-0.5 text-xs font-semibold w-fit whitespace-nowrap shrink-0 gap-1 transition-colors",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-gradient-to-r from-[oklch(0.68_0.19_40)] to-[oklch(0.62_0.2_35)] text-white",
        secondary:
          "border-[oklch(0.3_0.02_260)] bg-[oklch(0.22_0.02_260/0.8)] text-[oklch(0.75_0.02_260)]",
        outline:
          "border-[var(--border-glass)] text-foreground",
        pending:
          "border-[oklch(0.6_0.15_80/0.4)] bg-[oklch(0.4_0.1_80/0.2)] text-[oklch(0.85_0.12_80)] shadow-[0_0_8px_oklch(0.6_0.15_80/0.15)]",
        confirmed:
          "border-[oklch(0.55_0.15_155/0.4)] bg-[oklch(0.4_0.1_155/0.2)] text-[oklch(0.8_0.12_155)] shadow-[0_0_8px_oklch(0.55_0.15_155/0.15)]",
        completed:
          "border-[oklch(0.55_0.12_230/0.4)] bg-[oklch(0.4_0.08_230/0.2)] text-[oklch(0.8_0.08_230)] shadow-[0_0_8px_oklch(0.55_0.12_230/0.15)]",
        cancelled:
          "border-[oklch(0.55_0.15_25/0.4)] bg-[oklch(0.4_0.1_25/0.2)] text-[oklch(0.8_0.12_25)] shadow-[0_0_8px_oklch(0.55_0.15_25/0.15)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
