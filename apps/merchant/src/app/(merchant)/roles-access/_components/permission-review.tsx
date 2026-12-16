import { Check, ChevronDown, Minus } from "lucide-react";
import { Button } from "@orion/ui/button";
import { Card } from "@orion/ui/card";
import { cn } from "@orion/shared/utils";

interface PermissionReviewProps {
  subject: string;
  changes: { key: string; label: string; detail: string; allowed: boolean }[];
  saving: boolean;
  onDiscard: () => void;
  onSave: () => void;
}

export function PermissionReview({ subject, changes, saving, onDiscard, onSave }: PermissionReviewProps) {
  const count = changes.length;
  if (count === 0) return null;

  return (
    <Card variant="elevated" className="sticky bottom-3 z-10 flex flex-wrap items-start justify-between gap-2 border-accent/40 p-3 sm:items-center sm:px-4">
      <p role="status" className="sr-only">{count} pending changes for {subject}</p>
      <details key={subject} className="group min-w-0 flex-1 basis-48">
        <summary className="flex min-h-9 cursor-pointer list-none items-center gap-2 rounded px-1 text-sm font-medium text-foreground marker:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground group-open:rotate-180" />
          Review {count} {count === 1 ? "change" : "changes"} for {subject}
        </summary>
        <ul className="max-h-40 space-y-1.5 overflow-y-auto px-1 pb-2 pt-1">
          {changes.map(({ key, label, detail, allowed }) => {
            const Icon = allowed ? Check : Minus;
            return (
              <li key={key} className="flex items-start gap-2 text-sm">
                <Icon aria-hidden="true" className={cn("mt-0.5 size-4 shrink-0", allowed ? "text-success" : "text-muted-foreground")} />
                <span className="min-w-0 break-words">{label} · <span className="text-muted-foreground">{detail}</span></span>
              </li>
            );
          })}
        </ul>
      </details>
      <div className="flex w-full justify-end gap-2 sm:w-auto">
        <Button variant="ghost" disabled={saving} onClick={onDiscard}>Discard</Button>
        <Button className="px-2.5 text-xs" loading={saving} loadingText="Saving…" onClick={onSave}>Save changes</Button>
      </div>
    </Card>
  );
}
