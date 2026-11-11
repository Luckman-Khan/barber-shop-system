import * as React from "react";

import { cn } from "@/lib/utils";

function Label({ className, ...props }: React.ComponentProps<"label">) {
  return (
    <label
      data-slot="label"
      className={cn(
        "flex items-center gap-2 text-sm leading-none font-medium select-none text-[oklch(0.7_0.02_260)]",
        className,
      )}
      {...props}
    />
  );
}

export { Label };
