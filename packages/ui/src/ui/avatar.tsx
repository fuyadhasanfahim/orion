"use client";

import * as AvatarPrimitive from "@radix-ui/react-avatar";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@orion/shared/utils";

const avatarVariants = cva(
  "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted",
  {
    variants: {
      size: {
        sm: "size-7 text-xs",
        default: "size-9 text-sm",
        lg: "size-12 text-base",
      },
    },
    defaultVariants: { size: "default" },
  },
);

const STATUS_COLOR = {
  online: "bg-success",
  offline: "bg-muted-foreground",
  busy: "bg-destructive",
  away: "bg-warning",
} as const;

export interface AvatarProps extends VariantProps<typeof avatarVariants> {
  src?: string;
  alt?: string;
  fallback: string;
  status?: keyof typeof STATUS_COLOR;
  className?: string;
}

export function Avatar({ src, alt, fallback, status, size, className }: AvatarProps) {
  return (
    <span className="relative inline-flex">
      <AvatarPrimitive.Root className={cn(avatarVariants({ size, className }))}>
        {src && <AvatarPrimitive.Image src={src} alt={alt ?? ""} className="size-full object-cover" />}
        <AvatarPrimitive.Fallback className="flex size-full items-center justify-center font-medium text-muted-foreground">
          {fallback}
        </AvatarPrimitive.Fallback>
      </AvatarPrimitive.Root>
      {status && (
        <span
          className={cn(
            "absolute right-0 bottom-0 size-2.5 rounded-full ring-2 ring-background",
            STATUS_COLOR[status],
          )}
          aria-hidden="true"
        />
      )}
    </span>
  );
}
