import { Loader2 } from "lucide-react";
import { cn } from "@orion/shared/utils";

const SIZES = {
  sm: "size-4",
  default: "size-5",
  lg: "size-7",
} as const;

export function Spinner({
  size = "default",
  className,
  label = "Loading",
}: {
  size?: keyof typeof SIZES;
  className?: string;
  label?: string;
}) {
  return (
    <span role="status" className="inline-flex">
      <Loader2 className={cn("animate-spin text-muted-foreground", SIZES[size], className)} />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function InlineLoading({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
      <Spinner size="sm" />
      <span>{label}</span>
    </div>
  );
}
