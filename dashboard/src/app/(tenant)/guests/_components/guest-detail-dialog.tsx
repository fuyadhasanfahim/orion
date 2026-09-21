"use client";

import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { formatBDT } from "@/lib/format-currency";
import { formatCalendarDate } from "@/lib/format-date";
import { RESERVATION_STATUS_LABEL, RESERVATION_STATUS_VARIANT } from "./reservation-status";
import type { GuestDetailResponse } from "./types";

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
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  guestId: string | null;
}) {
  const { data, isLoading } = useQuery({
    queryKey: ["guests", guestId],
    queryFn: () => api.get<GuestDetailResponse>(`/api/guests/${guestId}`),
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
                )}
              </div>
            </>
          )}
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Close
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
