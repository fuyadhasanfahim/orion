"use client";

import { TablePagination, paginationQuery, useTablePagination, type PageMeta } from "@orion/ui/pagination";
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Merge, Pencil } from "lucide-react";
import { Badge } from "@orion/ui/badge";
import { Skeleton } from "@orion/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter,
  DialogClose,
} from "@orion/ui/dialog";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@orion/ui/table";
import { Button } from "@orion/ui/button";
import { api } from "@orion/shared/api/client";
import { formatBDT } from "@orion/shared/format-currency";
import { formatCalendarDate } from "@orion/shared/format-date";
import { RESERVATION_STATUS_LABEL, RESERVATION_STATUS_VARIANT } from "./reservation-status";
import type { GuestDetailResponse } from "./types";
import { GUEST_ID_TYPE_LABEL } from "./guest-id";
import { GuestEditDialog } from "./guest-edit-dialog";
import { GuestMergeDialog } from "./guest-merge-dialog";

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="text-sm text-foreground">{value}</dd>
    </div>
  );
}

export function GuestDetailDialog({
  open,
  onOpenChange,
  guestId,
  canEdit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  guestId: string | null;
  canEdit: boolean;
}) {
  const [editing, setEditing] = React.useState(false);
  const [merging, setMerging] = React.useState(false);
  const table = useTablePagination("guestHistory");
  const { page, pageSize } = table;
  const { data, isLoading } = useQuery({
    queryKey: ["guests", guestId, page, pageSize],
    queryFn: () => api.get<GuestDetailResponse & { pagination: PageMeta }>(
      `/api/guests/${guestId}?${paginationQuery(page, pageSize)}`,
    ),
    enabled: open && guestId !== null,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Guest details</DialogTitle>
          <DialogDescription>Guest information and reservation history.</DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-6">
          {isLoading || !data ? (
            <div className="space-y-3">
              <Skeleton className="h-6 w-full" />
              <Skeleton className="h-6 w-full" />
              <Skeleton className="h-6 w-full" />
            </div>
          ) : (
            <>
              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Field label="Name" value={data.guest.name} />
                <Field label="Phone" value={<span className="font-medium">{data.guest.phone}</span>} />
                <Field label="Email" value={data.guest.email ?? "—"} />
              </dl>

              <div className="space-y-3 border-t border-border pt-4">
                <div className="flex items-center gap-2">
                  <p className="text-xs font-medium text-muted-foreground">Identity</p>
                  {!data.guest.idNumber && (
                    <Badge variant="warning">
                      <AlertTriangle /> No ID on file
                    </Badge>
                  )}
                </div>
                <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <Field
                    label="ID document"
                    value={
                      data.guest.idType && data.guest.idNumber
                        ? `${GUEST_ID_TYPE_LABEL[data.guest.idType]} · ${data.guest.idNumber}`
                        : "—"
                    }
                  />
                  <Field label="Nationality" value={data.guest.nationality ?? "—"} />
                  <Field
                    label="Date of birth"
                    value={data.guest.dateOfBirth ? formatCalendarDate(data.guest.dateOfBirth) : "—"}
                  />
                  <div className="sm:col-span-3">
                    <Field label="Address" value={data.guest.address ?? "—"} />
                  </div>
                  {data.guest.notes && (
                    <div className="sm:col-span-3">
                      <Field label="Notes" value={<span className="whitespace-pre-line">{data.guest.notes}</span>} />
                    </div>
                  )}
                </dl>
              </div>

              <dl className="grid grid-cols-1 gap-4 border-t border-border pt-4 sm:grid-cols-3">
                <Field label="Total Reservations" value={data.summary.reservationCount} />
                <Field label="Total Nights" value={data.summary.totalNights} />
                <Field
                  label="Last Reservation"
                  value={
                    data.summary.lastReservationDate
                      ? formatCalendarDate(data.summary.lastReservationDate)
                      : "—"
                  }
                />
              </dl>

              <div className="space-y-2 border-t border-border pt-4">
                <p className="text-xs font-medium text-muted-foreground">Reservation History</p>
                {data.reservations.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No reservations yet.</p>
                ) : (
                  <>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Room</TableHead>
                          <TableHead>Check-in</TableHead>
                          <TableHead>Check-out</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Total</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {data.reservations.map((reservation) => (
                          <TableRow key={reservation.id}>
                            <TableCell>
                              {reservation.roomNumber} · {reservation.roomType.name}
                            </TableCell>
                            <TableCell>{formatCalendarDate(reservation.checkInDate)}</TableCell>
                            <TableCell>{formatCalendarDate(reservation.checkOutDate)}</TableCell>
                            <TableCell>
                              <Badge variant={RESERVATION_STATUS_VARIANT[reservation.status]} dot>
                                {RESERVATION_STATUS_LABEL[reservation.status]}
                              </Badge>
                            </TableCell>
                            <TableCell>{formatBDT(reservation.totalAmount)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                    <TablePagination state={table} meta={data.pagination} />
                  </>
                )}
              </div>
            </>
          )}
        </DialogBody>
        <DialogFooter>
          {canEdit && data && (
            <>
              <Button variant="ghost" icon={<Merge />} onClick={() => setMerging(true)} className="mr-auto">
                Merge duplicate
              </Button>
              <Button variant="outline" icon={<Pencil />} onClick={() => setEditing(true)}>
                Edit profile
              </Button>
            </>
          )}
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Close
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>

      <GuestEditDialog guest={editing && data ? data.guest : null} onOpenChange={(o) => !o && setEditing(false)} />
      <GuestMergeDialog
        guest={merging && data ? data.guest : null}
        onOpenChange={(o) => !o && setMerging(false)}
        onMerged={() => setMerging(false)}
      />
    </Dialog>
  );
}
