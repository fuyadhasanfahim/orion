"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Bell, CircleAlert, Info } from "lucide-react";
import { Button } from "../ui/button";
import { Dropdown, DropdownContent, DropdownItem, DropdownLabel, DropdownTrigger } from "../ui/dropdown";
import { EmptyState } from "../ui/empty-state";
import { api } from "@orion/shared/api/client";
import { cn } from "@orion/shared/utils";

// Live "needs attention" alerts from /api/notifications — worked out from the
// hotel's data on the server, nothing stored. "Unread" is per browser: an
// alert's id changes when its count changes, so a new situation shows again.
interface Alert {
  id: string;
  severity: "info" | "warning" | "critical";
  title: string;
  detail: string;
  href: string;
}

const SEEN_KEY = "orion.seen-alerts";

function readSeen(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

const ICON = { info: Info, warning: AlertTriangle, critical: CircleAlert } as const;
const TONE = { info: "text-info", warning: "text-warning", critical: "text-destructive" } as const;

export function useNotifications({ endpoint = "/api/notifications", scope, enabled = true }: {
  endpoint?: string;
  scope?: string;
  enabled?: boolean;
} = {}) {
  return useQuery({
    queryKey: ["notifications", endpoint, scope],
    queryFn: () => api.get<{ alerts: Alert[]; leavePendingCount?: number }>(endpoint),
    refetchInterval: 60_000,
    enabled,
  });
}

/** `endpoint`: the hotel's alerts by default; the Super Admin console passes its own. */
export function NotificationsButton({ endpoint, scope }: { endpoint?: string; scope?: string }) {
  const { data } = useNotifications({ endpoint, scope });
  const alerts = data?.alerts ?? [];
  // Alerts only arrive client-side, so the server render (no alerts) and the
  // first client render agree whatever localStorage holds.
  const [seen, setSeen] = React.useState<Set<string>>(() =>
    typeof window === "undefined" ? new Set() : readSeen(),
  );
  const unseen = alerts.filter((a) => !seen.has(a.id)).length;

  function markSeen(open: boolean) {
    if (!open || alerts.length === 0) return;
    const ids = alerts.map((a) => a.id);
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify(ids));
    } catch {
      // Private mode etc. — the dot just comes back next time.
    }
    setSeen(new Set(ids));
  }

  return (
    <Dropdown onOpenChange={markSeen}>
      <DropdownTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={unseen > 0 ? `Notifications (${unseen} new)` : "Notifications"}
          className="relative"
        >
          <Bell />
          {unseen > 0 && (
            <span className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-4 text-white">
              {unseen}
            </span>
          )}
        </Button>
      </DropdownTrigger>
      <DropdownContent align="end" className="w-80 p-1">
        {alerts.length === 0 ? (
          <EmptyState icon={<Bell />} title="All clear" description="Nothing needs your attention right now." />
        ) : (
          <>
            <DropdownLabel>Needs attention</DropdownLabel>
            {alerts.map((alert) => {
              const Icon = ICON[alert.severity];
              return (
                <DropdownItem key={alert.id} asChild className="items-start">
                  <Link href={alert.href}>
                    <Icon className={cn("mt-0.5", TONE[alert.severity])} />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-foreground">{alert.title}</span>
                      <span className="block text-xs text-muted-foreground">{alert.detail}</span>
                    </span>
                  </Link>
                </DropdownItem>
              );
            })}
          </>
        )}
      </DropdownContent>
    </Dropdown>
  );
}
