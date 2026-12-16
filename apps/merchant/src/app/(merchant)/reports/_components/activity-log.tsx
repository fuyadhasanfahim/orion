"use client";

import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { BedDouble, CalendarCheck, History, Settings, UserCog, Wallet, type LucideIcon } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@orion/ui/card";
import { SearchInput } from "@orion/ui/search-input";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@orion/ui/select";
import { Combobox } from "@orion/ui/combobox";
import { TablePagination, useTablePagination } from "@orion/ui/pagination";
import { Skeleton } from "@orion/ui/skeleton";
import { EmptyState } from "@orion/ui/empty-state";
import { PageError } from "@orion/ui/alert";
import { Button } from "@orion/ui/button";
import { api } from "@orion/shared/api/client";
import { formatDateTime } from "@orion/shared/format-date";
import { Tooltip } from "@orion/ui/tooltip";
import { cn } from "@orion/shared/utils";
import { useDebouncedValue } from "@orion/shared/hooks/use-debounced-value";
import type { ActivityItem, ActivityPage } from "./report-types";

const ALL = "all";

const CATEGORIES: Record<ActivityItem["category"], { label: string; icon: LucideIcon; tone: string }> = {
  reservation: { label: "Reservations", icon: CalendarCheck, tone: "bg-accent/15 text-accent" },
  room: { label: "Rooms", icon: BedDouble, tone: "bg-info/15 text-info" },
  billing: { label: "Billing", icon: Wallet, tone: "bg-success/15 text-success" },
  team: { label: "Team", icon: UserCog, tone: "bg-warning/15 text-warning" },
  settings: { label: "Settings", icon: Settings, tone: "bg-muted text-muted-foreground" },
};

export function ActivityLog() {
  const table = useTablePagination();
  const { page, pageSize, params, setFilters } = table;
  const search = (params.get("search") ?? "").slice(0, 200);
  const wantedCategory = params.get("category") ?? ALL;
  const category = Object.hasOwn(CATEGORIES, wantedCategory) ? wantedCategory : ALL;
  const actorId = params.get("actorId") || ALL;
  const debouncedSearch = useDebouncedValue(search, 400);

  const { data: actors } = useQuery({
    queryKey: ["reports", "activity", "actors"],
    queryFn: () => api.get<{ actors: { id: string; name: string }[] }>("/api/reports/activity/actors"),
  });

  const { data, isLoading, isError, refetch, isFetching, isPlaceholderData } = useQuery({
    queryKey: ["reports", "activity", { category, actorId, search: debouncedSearch, page, pageSize }],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (category !== ALL) params.set("category", category);
      if (actorId !== ALL) params.set("actorId", actorId);
      if (debouncedSearch) params.set("search", debouncedSearch);
      return api.get<ActivityPage>(`/api/reports/activity?${params.toString()}`);
    },
    placeholderData: (previous) => previous,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <History className="size-4 text-accent" /> Activity log
        </CardTitle>
        <CardDescription>Everything your team did, newest first.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            value={search}
            maxLength={200}
        onChange={(e) => setFilters({ search: e.target.value }, true)}
            onClear={() => setFilters({ search: null })}
            placeholder="Search activity…"
            className="w-full max-w-xs"
            loading={isFetching && !isLoading}
          />
          <div className="w-44">
            <Select value={category} onValueChange={(value) => setFilters({ category: value === ALL ? null : value })}>
              <SelectTrigger>
                {category === ALL ? "All areas" : CATEGORIES[category as ActivityItem["category"]].label}
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All areas</SelectItem>
                {Object.entries(CATEGORIES).map(([value, c]) => (
                  <SelectItem key={value} value={value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="w-48">
            <Combobox
              aria-label="Filter by staff member"
              value={actorId}
              onChange={(value) => setFilters({ actorId: !value || value === ALL ? null : value })}
              options={[
                { value: ALL, label: "Everyone" },
                ...(actors?.actors ?? []).map((actor) => ({ value: actor.id, label: actor.name })),
              ]}
              placeholder="Staff member"
              searchPlaceholder="Search staff…"
              clearable={false}
            />
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : isError || !data ? (
          <PageError
            description="Couldn't load the activity log."
            action={
              <Button variant="outline" onClick={() => refetch()}>
                Retry
              </Button>
            }
          />
        ) : data.data.length === 0 ? (
          <EmptyState
            icon={<History />}
            title="No activity found"
            description={
              debouncedSearch || category !== ALL || actorId !== ALL
                ? "Try a different filter or search."
                : "Actions like bookings, check-ins, payments and setting changes will appear here."
            }
          />
        ) : (
          <>
            <ol className="relative space-y-1">
              {data.data.map((item, i) => {
                const c = CATEGORIES[item.category] ?? CATEGORIES.settings;
                return (
                  <li key={item.id} className="relative flex gap-3 rounded-lg px-2 py-2.5 hover:bg-muted/40">
                    {/* timeline rail */}
                    {i < data.data.length - 1 && (
                      <span className="absolute top-11 bottom-0 left-[1.4rem] w-px bg-border" aria-hidden="true" />
                    )}
                    <span className={cn("z-10 flex size-8 shrink-0 items-center justify-center rounded-full", c.tone)}>
                      <c.icon className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-foreground">{item.summary}</p>
                      <p className="text-xs text-muted-foreground">
                        <span className="font-medium">{item.actorName}</span> · {c.label} ·{" "}
                        <Tooltip label={formatDateTime(item.createdAt)}>
                          <time dateTime={item.createdAt} className="cursor-default">
                            {formatDistanceToNow(new Date(item.createdAt), { addSuffix: true })}
                            <span className="sr-only">, {formatDateTime(item.createdAt)}</span>
                          </time>
                        </Tooltip>
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </>
        )}
      <TablePagination state={table} meta={data?.pagination} busy={isPlaceholderData} />
      </CardContent>
    </Card>
  );
}
