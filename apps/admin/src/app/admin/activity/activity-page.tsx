"use client";

import { useQuery } from "@tanstack/react-query";
import { Activity } from "lucide-react";
import { Card } from "@orion/ui/card";
import { Badge } from "@orion/ui/badge";
import { Button } from "@orion/ui/button";
import { Combobox } from "@orion/ui/combobox";
import { SearchInput } from "@orion/ui/search-input";
import { TablePagination, useTablePagination, type PageMeta } from "@orion/ui/pagination";
import { Skeleton } from "@orion/ui/skeleton";
import { PageError } from "@orion/ui/alert";
import { EmptyState } from "@orion/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@orion/ui/table";
import { api } from "@orion/shared/api/client";
import { formatDateTime } from "@orion/shared/format-date";
import { useDebouncedValue } from "@orion/shared/hooks/use-debounced-value";
import { PLATFORM_ORGANIZATIONS_QUERY_KEY } from "../organizations/_components/organizations-query";
import type { OrganizationListItem } from "../organizations/_components/types";

interface ActivityRow {
  id: string;
  organization: { id: string; name: string };
  actorName: string;
  action: string;
  category: string;
  summary: string;
  createdAt: string;
}

const ALL = "ALL";

/** Every hotel's activity log in one feed, newest first. */
export function ActivityPage() {
  const table = useTablePagination();
  const { page, pageSize, params, setFilters } = table;
  const search = (params.get("search") ?? "").slice(0, 200);
  const hotel = params.get("organizationId") || ALL;
  const debounced = useDebouncedValue(search.trim(), 300);
  const { data: orgs } = useQuery({
    queryKey: PLATFORM_ORGANIZATIONS_QUERY_KEY,
    queryFn: () => api.get<{ organizations: OrganizationListItem[] }>("/api/platform/organizations"),
  });
  const { data, isLoading, isError, isFetching, refetch, isPlaceholderData } = useQuery({
    queryKey: ["platform", "activity", debounced, hotel, page, pageSize],
    queryFn: () =>
      api.get<{ data: ActivityRow[]; pagination: PageMeta }>(
        `/api/platform/activity?${new URLSearchParams({
          page: String(page), pageSize: String(pageSize),
          ...(debounced ? { search: debounced } : {}),
          ...(hotel !== ALL ? { organizationId: hotel } : {}),
        })}`,
      ),
    placeholderData: (previous) => previous,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Activity</h1>
        <p className="text-sm text-muted-foreground">What staff did across every hotel, and Orion&rsquo;s own changes.</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <SearchInput
          className="max-w-sm"
          placeholder="Search what happened or who"
          value={search}
          loading={isFetching && !isLoading}
          maxLength={200}
          onChange={(e) => setFilters({ search: e.target.value }, true)}
          onClear={() => setFilters({ search: null })}
        />
        <Combobox
          aria-label="Filter by hotel"
          className="w-56"
          value={hotel}
          onChange={(value) => setFilters({ organizationId: !value || value === ALL ? null : value })}
          options={[
            { value: ALL, label: "All hotels" },
            ...(orgs?.organizations ?? []).map((organization) => ({ value: organization.id, label: organization.name })),
          ]}
          placeholder="Hotel"
          searchPlaceholder="Search hotels…"
          clearable={false}
        />
      </div>
      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : isError || !data ? (
        <Card className="p-6">
          <PageError
            description="Couldn't load activity."
            action={
              <Button variant="outline" onClick={() => refetch()}>
                Retry
              </Button>
            }
          />
        </Card>
      ) : data.data.length === 0 ? (
        <Card className="p-6">
          <EmptyState icon={<Activity />} title="No activity" description="Nothing matches these filters." />
        </Card>
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Hotel</TableHead>
                <TableHead>Who</TableHead>
                <TableHead>What</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.data.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="whitespace-nowrap text-xs">{formatDateTime(r.createdAt)}</TableCell>
                  <TableCell>{r.organization.name}</TableCell>
                  <TableCell>{r.actorName}</TableCell>
                  <TableCell>
                    <Badge variant="neutral" className="mr-2">
                      {r.category}
                    </Badge>
                    {r.summary}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}
      <TablePagination state={table} meta={data?.pagination} busy={isPlaceholderData} />
    </div>
  );
}
