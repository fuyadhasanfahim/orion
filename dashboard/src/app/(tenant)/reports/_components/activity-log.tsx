"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import {
  BedDouble,
  CalendarCheck,
  History,
  Settings,
  UserCog,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SearchInput } from "@/components/ui/search-input";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { PageError } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SimpleTooltip } from "@/components/ui/tooltip";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/format-date";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import type { ActivityItem, ActivityPage } from "./report-types";

const PAGE_SIZE = 20;
const ALL = "all";

const CATEGORIES: Record<ActivityItem["category"], { label: string; icon: LucideIcon; tone: string }> = {
  reservation: { label: "Reservations", icon: CalendarCheck, tone: "bg-accent/15 text-accent" },
  room: { label: "Rooms", icon: BedDouble, tone: "bg-info/15 text-info" },
  billing: { label: "Billing", icon: Wallet, tone: "bg-success/15 text-success" },
  team: { label: "Team", icon: UserCog, tone: "bg-warning/15 text-warning" },
  settings: { label: "Settings", icon: Settings, tone: "bg-muted text-muted-foreground" },
};

export function ActivityLog() {
  const [category, setCategory] = React.useState<string>(ALL);
  const [actorId, setActorId] = React.useState<string>(ALL);
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const debouncedSearch = useDebouncedValue(search, 400);

  // Any filter change goes back to page 1 (render-time reset, as in the staff table).
  const filterKey = `${category}|${actorId}|${debouncedSearch}`;
  const [prevFilterKey, setPrevFilterKey] = React.useState(filterKey);
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey);
    setPage(1);
  }

  const { data: actors } = useQuery({
    queryKey: ["reports", "activity", "actors"],
    queryFn: () => api.get<{ actors: { id: string; name: string }[] }>("/api/reports/activity/actors"),
  });

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["reports", "activity", { category, actorId, search: debouncedSearch, page }],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (category !== ALL) params.set("category", category);
      if (actorId !== ALL) params.set("actorId", actorId);
      if (debouncedSearch) params.set("search", debouncedSearch);
      return api.get<ActivityPage>(`/api/reports/activity?${params.toString()}`);
    },
    placeholderData: (previous) => previous,
  });

  const actorName = actors?.actors.find((a) => a.id === actorId)?.name;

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
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch("")}
            placeholder="Search activity…"
            className="w-full max-w-xs"
            loading={isFetching && !isLoading}
          />
          <div className="w-44">
            <Select value={category} onValueChange={setCategory}>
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
            <Select value={actorId} onValueChange={setActorId}>
              <SelectTrigger>{actorId === ALL ? "Everyone" : (actorName ?? "Staff member")}</SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Everyone</SelectItem>
                {(actors?.actors ?? []).map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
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
                        <SimpleTooltip label={formatDateTime(item.createdAt)}>
                          <time dateTime={item.createdAt} className="cursor-default">
                            {formatDistanceToNow(new Date(item.createdAt), { addSuffix: true })}
                          </time>
                        </SimpleTooltip>
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                {data.pagination.total} entr{data.pagination.total === 1 ? "y" : "ies"}
              </p>
              {data.pagination.totalPages > 1 && (
                <Pagination
                  page={data.pagination.page}
                  pageCount={data.pagination.totalPages}
                  onPageChange={setPage}
                  disabled={isFetching}
                />
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
