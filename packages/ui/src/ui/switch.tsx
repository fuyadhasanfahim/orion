"use client";

import * as SwitchPrimitive from "@radix-ui/react-switch";
import { cn } from "@orion/shared/utils";

export function Switch({
  className,
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        "peer inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-transparent shadow-sm outline-none transition-colors",
        "bg-muted data-[state=checked]:bg-accent",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        className={cn(
          "pointer-events-none block size-4 translate-x-0.5 rounded-full bg-white shadow-sm transition-transform",
          "data-[state=checked]:translate-x-4.5",
        )}
      />
    </SwitchPrimitive.Root>
  );
}
