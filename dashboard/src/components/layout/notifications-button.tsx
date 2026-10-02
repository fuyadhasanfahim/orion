"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Bell, CircleAlert, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dropdown, DropdownContent, DropdownItem, DropdownLabel, DropdownTrigger } from "@/components/ui/dropdown";
import { EmptyState } from "@/components/ui/empty-state";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/provider";
import { msg } from "@/lib/i18n/translate";

// Live "needs attention" alerts from /api/notifications — worked out from the
// hotel's data on the server, nothing stored. "Unread" is per browser: an
// alert's id changes when its count changes, so a new situation shows again.
interface Alert {
  id: string;
  kind: string;
  count: number;
  severity: "info" | "warning" | "critical";
  title: string;
  detail: string;
  href: string;
}

const SEEN_KEY = "orion.seen-alerts";

// Wording per alert kind: [one, many, detail]. English is the translation key;
// the server's own English title is the fallback for an unknown kind.
const ALERT_TEXT: Record<string, [string, string, string]> = {
  overdue: [
    msg("1 guest past check-out"),
    msg("{count} guests past check-out"),
    msg("Still checked in after their departure date — check out or extend."),
  ],
  "rooms-not-ready": [
    msg("1 arrival today waiting on a room"),
    msg("{count} arrivals today waiting on a room"),
    msg("The room isn't clean or inspected yet."),
  ],
  arrivals: [msg("1 arrival expected today"), msg("{count} arrivals expected today"), msg("Not checked in yet.")],
  unconfirmed: [
    msg("1 booking still pending"),
    msg("{count} bookings still pending"),
    msg("Arriving within two days but not confirmed."),
  ],
  "my-tasks": [
    msg("1 task assigned to you"),
    msg("{count} tasks assigned to you"),
    msg("Open repairs or jobs with your name on them."),
  ],
  "urgent-tasks": [msg("1 urgent task open"), msg("{count} urgent tasks open"), msg("Marked urgent in Maintenance.")],
  owing: [
    msg("1 departed guest still owes money"),
    msg("{count} departed guests still owe money"),
    msg("Checked out with an unpaid folio balance."),
  ],
};

function readSeen(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

const ICON = { info: Info, warning: AlertTriangle, critical: CircleAlert } as const;
const TONE = { info: "text-info", warning: "text-warning", critical: "text-destructive" } as const;

export function NotificationsButton() {
  const { data } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => api.get<{ alerts: Alert[] }>("/api/notifications"),
    refetchInterval: 60_000,
  });
  const alerts = data?.alerts ?? [];
  const t = useT();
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
          aria-label={unseen > 0 ? t("Notifications ({count} new)", { count: unseen }) : t("Notifications")}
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
          <EmptyState icon={<Bell />} title={t("All clear")} description={t("Nothing needs your attention right now.")} />
        ) : (
          <>
            <DropdownLabel>{t("Needs attention")}</DropdownLabel>
            {alerts.map((alert) => {
              const Icon = ICON[alert.severity];
              return (
                <DropdownItem key={alert.id} asChild className="items-start">
                  <Link href={alert.href}>
                    <Icon className={cn("mt-0.5", TONE[alert.severity])} />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-foreground">
                        {ALERT_TEXT[alert.kind]
                          ? t(ALERT_TEXT[alert.kind]![alert.count === 1 ? 0 : 1], { count: alert.count })
                          : alert.title}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {ALERT_TEXT[alert.kind] ? t(ALERT_TEXT[alert.kind]![2]) : alert.detail}
                      </span>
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
