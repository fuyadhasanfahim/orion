"use client";

import * as React from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface IconButtonBaseProps {
  /** Native title tooltip and accessible name — an icon alone never names the action. */
  label: string;
  icon: React.ReactNode;
  variant?: "ghost" | "outline" | "destructive";
  className?: string;
}

type IconButtonProps = IconButtonBaseProps &
  (
    | ({ href: string } & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href">)
    | ({ href?: undefined; loading?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>)
  );

/**
 * Compact icon-only action for table rows: the label is the browser's native
 * hover tooltip (title) and the aria-label. Pass `href` for a link.
 */
export function IconButton({ label, icon, variant = "ghost", className, ...props }: IconButtonProps) {
  const classes = cn(
    buttonVariants({ variant, size: "icon-sm" }),
    variant === "ghost" && "text-muted-foreground hover:text-foreground",
    className,
  );

  if (props.href !== undefined) {
    const { href, ...anchorProps } = props;
    return (
      <Link href={href} aria-label={label} title={label} className={classes} {...anchorProps}>
        {icon}
      </Link>
    );
  }

  const {
    loading,
    disabled,
    type = "button",
    ...buttonProps
  } = props as {
    loading?: boolean;
  } & React.ButtonHTMLAttributes<HTMLButtonElement>;
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      aria-busy={loading || undefined}
      disabled={disabled || loading}
      className={classes}
      {...buttonProps}
    >
      {loading ? <Loader2 className="animate-spin" aria-hidden="true" /> : icon}
    </button>
  );
}
