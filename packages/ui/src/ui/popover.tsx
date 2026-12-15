"use client";

import * as PopoverPrimitive from "@radix-ui/react-popover";
import { cn } from "@orion/shared/utils";

export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;

export function PopoverContent({
  className,
  sideOffset = 8,
  children,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Content>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        sideOffset={sideOffset}
        className={cn(
          "z-50 w-72 rounded-lg border border-border bg-surface-elevated p-3 text-sm text-foreground shadow-lg glow-accent-sm",
          "data-[state=open]:animate-scale-in origin-(--radix-popover-content-transform-origin)",
          className,
        )}
        {...props}
      >
        {children}
        <PopoverPrimitive.Arrow className="fill-surface-elevated" />
      </PopoverPrimitive.Content>
    </PopoverPrimitive.Portal>
  );
}
