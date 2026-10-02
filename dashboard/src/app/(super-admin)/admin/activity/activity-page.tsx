"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { PageError } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format-date";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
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
  const [search, setSearch] = React.useState("");
  const [hotel, setHotel] = React.useState(ALL);
  const [page, setPage] = React.useState(1);
  const debounced = useDebouncedValue(search.trim(), 300);
  const { data: orgs } = useQuery({
    queryKey: PLATFORM_ORGANIZATIONS_QUERY_KEY,
    queryFn: () => api.get<{ organizations: OrganizationListItem[] }>("/api/platform/organizations"),
  });
  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["platform", "activity", debounced, hotel, page],
    queryFn: () =>
      api.get<{ data: ActivityRow[]; pagination: { total: number; totalPages: number } }>(
        `/api/platform/activity?${new URLSearchParams({
          page: String(page),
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
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          onClear={() => setSearch("")}
        />
        <Select
          value={hotel}
          onValueChange={(v) => {
            setHotel(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-56">
            {hotel === ALL ? "All hotels" : (orgs?.organizations.find((o) => o.id === hotel)?.name ?? "Hotel")}
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All hotels</SelectItem>
            {(orgs?.organizations ?? []).map((o) => (
              <SelectItem key={o.id} value={o.id}>
                {o.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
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
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>{data.pagination.total} entries</span>
            <Pagination page={page} pageCount={data.pagination.totalPages} onPageChange={setPage} />
          </div>
        </>
      )}
    </div>
  );
}
