"use client";

import * as React from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Tooltip } from "./tooltip";
import { buttonVariants } from "./button";
import { cn } from "@orion/shared/utils";

interface IconButtonBaseProps {
  /** Accessible name for the action. */
  label: string;
  icon: React.ReactNode;
  tooltip?: string;
  variant?: "ghost" | "outline" | "destructive";
  className?: string;
}

type IconButtonProps = IconButtonBaseProps &
  (
    | ({ href: string } & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "title">)
    | ({ href?: undefined; loading?: boolean } & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "title">)
  );

export function IconButton({ label, icon, tooltip = label, variant = "ghost", className, ...props }: IconButtonProps) {
  const classes = cn(
    buttonVariants({ variant, size: "icon-sm" }),
    variant === "ghost" && "text-muted-foreground hover:text-foreground",
    className,
  );

  if (props.href !== undefined) {
    const { href, ...anchorProps } = props;
    return (
      <Tooltip label={tooltip}>
        <Link href={href} aria-label={label} className={classes} {...anchorProps}>{icon}</Link>
      </Tooltip>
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
    <Tooltip label={tooltip}>
      <button
        type={type}
        aria-label={label}
        aria-busy={loading || undefined}
        disabled={disabled || loading}
        className={classes}
        {...buttonProps}
      >
        {loading ? <Loader2 className="animate-spin" aria-hidden="true" /> : icon}
      </button>
    </Tooltip>
  );
}
