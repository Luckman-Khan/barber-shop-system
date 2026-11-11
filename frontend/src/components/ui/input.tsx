import * as React from "react";

import { cn } from "@/lib/utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "flex h-11 w-full min-w-0 rounded-lg border border-[var(--border-glass)] bg-[var(--surface-glass)] backdrop-blur-md px-4 py-2 text-base text-foreground shadow-sm transition-all duration-200 outline-none placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-40 md:text-sm",
        "focus:border-[oklch(0.68_0.19_40/0.6)] focus:ring-2 focus:ring-[oklch(0.68_0.19_40/0.15)] focus:shadow-[0_0_16px_oklch(0.68_0.19_40/0.1)]",
        "file:text-foreground file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
