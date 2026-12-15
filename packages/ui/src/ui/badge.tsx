import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@orion/shared/utils";

export const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap [&_svg]:size-3",
  {
    variants: {
      variant: {
        neutral: "border-border bg-muted text-muted-foreground",
        success: "border-success/20 bg-success/10 text-success",
        warning: "border-warning/25 bg-warning/15 text-warning",
        destructive: "border-destructive/20 bg-destructive/10 text-destructive",
        info: "border-info/20 bg-info/10 text-info",
        outline: "border-border-strong bg-transparent text-foreground",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  dot?: boolean;
}

export function Badge({ className, variant, dot, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant, className }))} {...props}>
      {dot && (
        <span
          className="size-1.5 rounded-full bg-current"
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}

/** Semantic status → visual variant, so callers never hardcode colors. */
const STATUS_VARIANT: Record<string, BadgeProps["variant"]> = {
  available: "success",
  confirmed: "success",
  active: "success",
  accepted: "success",
  occupied: "info",
  reserved: "info",
  pending: "warning",
  cleaning: "warning",
  maintenance: "warning",
  cancelled: "destructive",
  expired: "destructive",
  revoked: "destructive",
};

export function StatusBadge({
  status,
  className,
  ...props
}: { status: string } & Omit<BadgeProps, "variant" | "children">) {
  const variant = STATUS_VARIANT[status.toLowerCase()] ?? "neutral";
  return (
    <Badge variant={variant} dot className={cn("capitalize", className)} {...props}>
      {status}
    </Badge>
  );
}
