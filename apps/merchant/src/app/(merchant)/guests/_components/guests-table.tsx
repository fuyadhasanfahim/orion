"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Eye, Users } from "lucide-react";
import { Card } from "@orion/ui/card";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@orion/ui/table";
import { EmptyState } from "@orion/ui/empty-state";
import { Skeleton } from "@orion/ui/skeleton";
import { PageError } from "@orion/ui/alert";
import { Button } from "@orion/ui/button";
import { SearchInput } from "@orion/ui/search-input";
import { TablePagination, useTablePagination } from "@orion/ui/pagination";
import { api } from "@orion/shared/api/client";
import { formatCalendarDate } from "@orion/shared/format-date";
import { GUESTS_QUERY_KEY } from "./guests-query";
import { GuestDetailDialog } from "./guest-detail-dialog";
import type { GuestListResponse } from "./types";
import { IconButton } from "@orion/ui/icon-button";
import { useDebouncedValue } from "@orion/shared/hooks/use-debounced-value";


export function GuestsTable({ canEdit }: { canEdit: boolean }) {
  const table = useTablePagination();
  const { page, pageSize, params, setFilters } = table;
  const search = (params.get("search") ?? "").slice(0, 200);
  const [viewingId, setViewingId] = React.useState<string | null>(null);
  const debouncedSearch = useDebouncedValue(search, 400);

  const { data, isLoading, isError, refetch, isFetching, isPlaceholderData } = useQuery({
    queryKey: [...GUESTS_QUERY_KEY, { search: debouncedSearch, page, pageSize }],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (debouncedSearch) params.set("search", debouncedSearch);
      return api.get<GuestListResponse>(`/api/guests?${params.toString()}`);
    },
    placeholderData: (previous) => previous,
  });

  const guests = data?.data ?? [];
  const searching = search.length > 0;

  return (
    <div className="space-y-4">
      <SearchInput
        value={search}
        maxLength={200}
        onChange={(e) => setFilters({ search: e.target.value }, true)}
        onClear={() => setFilters({ search: null })}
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
                      <IconButton label="View details" icon={<Eye />} onClick={() => setViewingId(guest.id)} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}

      <TablePagination state={table} meta={data?.pagination} busy={isPlaceholderData} />
      <GuestDetailDialog
        canEdit={canEdit}
        open={viewingId !== null}
        guestId={viewingId}
        onOpenChange={(open) => !open && setViewingId(null)}
      />
    </div>
  );
}
