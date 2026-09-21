"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Eye, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { PageError } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { Pagination } from "@/components/ui/pagination";
import { api } from "@/lib/api";
import { formatCalendarDate } from "@/lib/format-date";
import { GUESTS_QUERY_KEY } from "./guests-query";
import { GuestDetailDialog } from "./guest-detail-dialog";
import type { GuestListResponse } from "./types";

const PAGE_SIZE = 20;

// Same inline debounce idiom used for the guest-phone lookup in the
// reservation form (no shared debounce hook exists in this codebase yet) —
// avoids firing a search request on every keystroke.
function useDebouncedValue(value: string, delayMs: number): string {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export function GuestsTable() {
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [viewingId, setViewingId] = React.useState<string | null>(null);
  const debouncedSearch = useDebouncedValue(search, 400);

  // Reset back to page 1 whenever the (debounced) search term changes —
  // never leaves the user stranded on a page that no longer exists. Adjusted
  // during render (React's recommended pattern for "reset state when an
  // input changes") rather than in an effect, so it takes effect in the same
  // render instead of firing an extra one.
  const [prevDebouncedSearch, setPrevDebouncedSearch] = React.useState(debouncedSearch);
  if (debouncedSearch !== prevDebouncedSearch) {
    setPrevDebouncedSearch(debouncedSearch);
    setPage(1);
  }

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: [...GUESTS_QUERY_KEY, { search: debouncedSearch, page, pageSize: PAGE_SIZE }],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (debouncedSearch) params.set("search", debouncedSearch);
      return api.get<GuestListResponse>(`/api/guests?${params.toString()}`);
    },
    placeholderData: (previous) => previous,
  });

  const guests = data?.data ?? [];
  const pagination = data?.pagination;
  const searching = search.length > 0;

  return (
    <div className="space-y-4">
      <SearchInput
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        onClear={() => setSearch("")}
        placeholder="Search by name, phone, or email..."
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
            description="Couldn't load guests."
            action={
              <Button variant="outline" onClick={() => refetch()}>
                Retry
              </Button>
            }
          />
        </Card>
      ) : guests.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            icon={<Users />}
            title={searching ? "No guests found" : "No guests yet"}
            description={
              searching
                ? "No guests match your search. Try a different name, phone, or email."
                : "Guests will appear here automatically when you create reservations."
            }
          />
        </Card>
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Reservations</TableHead>
                <TableHead>Last Reservation</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {guests.map((guest) => (
                <TableRow key={guest.id}>
                  <TableCell>{guest.name}</TableCell>
                  <TableCell className="font-medium text-foreground">{guest.phone}</TableCell>
                  <TableCell>{guest.email ?? "—"}</TableCell>
                  <TableCell>{guest.reservationCount}</TableCell>
                  <TableCell>
                    {guest.lastReservationDate
                      ? formatCalendarDate(guest.lastReservationDate)
                      : "—"}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end">
                      <Button
                        variant="outline"
                        size="sm"
                        icon={<Eye />}
                        onClick={() => setViewingId(guest.id)}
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

      <GuestDetailDialog
        open={viewingId !== null}
        guestId={viewingId}
        onOpenChange={(open) => !open && setViewingId(null)}
      />
    </div>
  );
}
