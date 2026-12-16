"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@orion/shared/utils";

export function Tooltip({ label, children, className }: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  const [dismissed, setDismissed] = useState(false);

  return (
    <span
      className={cn("group/tooltip relative inline-flex", className)}
      onMouseLeave={() => setDismissed(false)}
      onBlur={() => setDismissed(false)}
      onKeyDown={(event) => { if (event.key === "Escape") setDismissed(true); }}
    >
      {children}
      {!dismissed && (
        <span aria-hidden="true" className="invisible absolute right-0 bottom-full z-30 w-max max-w-56 pb-1 group-hover/tooltip:visible group-has-[:focus-visible]/tooltip:visible">
          <span className="block rounded-md bg-foreground px-2 py-1 text-xs font-medium text-background shadow-sm">{label}</span>
        </span>
      )}
    </span>
  );
}
