"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Eye, UsersRound } from "lucide-react";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { PageError } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { Pagination } from "@/components/ui/pagination";
import { api } from "@/lib/api";
import { STAFF_QUERY_KEY } from "./staff-query";
import { StaffDetailDialog } from "./staff-detail-dialog";
import { TENANT_ROLE_LABEL } from "./staff-role";
import type { StaffListResponse } from "./types";

const PAGE_SIZE = 20;

// Same inline debounce idiom the Guests table uses (no shared debounce hook
// exists in this codebase yet) — avoids firing a search request on every
// keystroke.
function useDebouncedValue(value: string, delayMs: number): string {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export function StaffTable() {
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [viewingId, setViewingId] = React.useState<string | null>(null);
  const debouncedSearch = useDebouncedValue(search, 400);

  // Reset back to page 1 whenever the (debounced) search term changes — see
  // the identical pattern in guests-table.tsx for why this runs during
  // render rather than in an effect.
  const [prevDebouncedSearch, setPrevDebouncedSearch] = React.useState(debouncedSearch);
  if (debouncedSearch !== prevDebouncedSearch) {
    setPrevDebouncedSearch(debouncedSearch);
    setPage(1);
  }

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: [...STAFF_QUERY_KEY, { search: debouncedSearch, page, pageSize: PAGE_SIZE }],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (debouncedSearch) params.set("search", debouncedSearch);
      return api.get<StaffListResponse>(`/api/staff?${params.toString()}`);
    },
    placeholderData: (previous) => previous,
  });

  const staff = data?.data ?? [];
  const pagination = data?.pagination;
  const searching = search.length > 0;

  return (
    <div className="space-y-4">
      <SearchInput
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        onClear={() => setSearch("")}
        placeholder="Search staff..."
        className="max-w-sm"
        loading={isFetching && !isLoading}
      />

      {isLoading ? (
        <Card className="space-y-3 p-6">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </Card>
      ) : isError ? (
        <Card className="p-6">
          <PageError
            description="Couldn't load staff."
            action={
              <Button variant="outline" onClick={() => refetch()}>
                Retry
              </Button>
            }
          />
        </Card>
      ) : staff.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            icon={<UsersRound />}
            title={searching ? "No staff found" : "No staff members yet."}
            description={searching ? "No staff match your search. Try a different name or email." : undefined}
          />
        </Card>
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {staff.map((member) => (
                <TableRow key={member.id}>
                  <TableCell>{member.name}</TableCell>
                  <TableCell>{member.email}</TableCell>
                  <TableCell>
                    <Badge>{TENANT_ROLE_LABEL[member.role]}</Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end">
                      <Button
                        variant="outline"
                        size="sm"
                        icon={<Eye />}
                        onClick={() => setViewingId(member.id)}
                      >
                        View
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {pagination && (
            <Pagination
              page={pagination.page}
              pageCount={pagination.totalPages}
              onPageChange={setPage}
              disabled={isFetching}
            />
          )}
        </>
      )}

      <StaffDetailDialog
        open={viewingId !== null}
        staffId={viewingId}
        onOpenChange={(open) => !open && setViewingId(null)}
      />
    </div>
  );
}
