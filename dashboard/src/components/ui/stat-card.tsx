"use client";

import * as React from "react";
import { animate, motion, useReducedMotion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export type StatFormat = "number" | "decimal" | "money" | "percent";

function formatStat(value: number, format: StatFormat): string {
  if (format === "money") {
    return `৳${value.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
  }
  if (format === "decimal") return value.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const rounded = Math.round(value).toLocaleString("en-US");
  return format === "percent" ? `${rounded}%` : rounded;
}

/**
 * Counts up from the previous value to `value` (from 0 on first render).
 * Display only — the number shown at rest is always the exact target.
 */
export function AnimatedNumber({ value, format = "number" }: { value: number; format?: StatFormat }) {
  const reduceMotion = useReducedMotion();
  const ref = React.useRef<HTMLSpanElement>(null);
  const previous = React.useRef(0);

  React.useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (reduceMotion) {
      node.textContent = formatStat(value, format);
      previous.current = value;
      return;
    }
    const controls = animate(previous.current, value, {
      duration: 0.9,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => {
        node.textContent = formatStat(latest, format);
      },
    });
    previous.current = value;
    return () => controls.stop();
  }, [value, format, reduceMotion]);

  // Rendered text is a fixed starting point; the effect owns every update
  // after mount (writing textContent directly avoids a re-render per frame).
  return (
    <span ref={ref} className="tabular-nums">
      {formatStat(0, format)}
    </span>
  );
}

const TONES = {
  default: "bg-muted text-muted-foreground",
  accent: "bg-accent/15 text-accent",
  success: "bg-success/15 text-success",
  warning: "bg-warning/15 text-warning",
  destructive: "bg-destructive/15 text-destructive",
  info: "bg-info/15 text-info",
} as const;

export interface StatCardProps {
  label: string;
  value: number;
  format?: StatFormat;
  icon: LucideIcon;
  hint?: React.ReactNode;
  tone?: keyof typeof TONES;
  /** Position in its grid — staggers the entrance. */
  index?: number;
}

export function StatCard({ label, value, format, icon: Icon, hint, tone = "default", index = 0 }: StatCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: index * 0.06, ease: [0.16, 1, 0.3, 1] }}
    >
      <Card className="flex h-full items-start gap-3 p-4">
        <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", TONES[tone])}>
          <Icon className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-muted-foreground">{label}</p>
          <p className="text-2xl font-semibold tracking-tight text-foreground">
            <AnimatedNumber value={value} format={format} />
          </p>
          {hint && <p className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</p>}
        </div>
      </Card>
    </motion.div>
  );
}

export function StatGrid({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("grid grid-cols-2 gap-3 lg:grid-cols-4", className)}>{children}</div>;
}

export function StatGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <StatGrid>
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className="h-[88px] w-full rounded-xl" />
      ))}
    </StatGrid>
  );
}
