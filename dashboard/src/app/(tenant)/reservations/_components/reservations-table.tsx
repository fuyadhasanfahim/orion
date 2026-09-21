"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, Eye, Pencil, XCircle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { PageError } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ConfirmModal } from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/api";
import { formatBDT } from "@/lib/format-currency";
import { formatCalendarDate } from "@/lib/format-date";
import { RESERVATIONS_QUERY_KEY } from "./reservations-query";
import { ReservationFormDialog } from "./reservation-form-dialog";
import { ReservationDetailDialog } from "./reservation-detail-dialog";
import { RESERVATION_STATUS_LABEL, RESERVATION_STATUS_VARIANT } from "./reservation-status";
import type { ReservationListItem } from "./types";

const CANCELLABLE_STATUSES = new Set(["PENDING", "CONFIRMED"]);

export function ReservationsTable() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = React.useState<{ open: boolean; reservation: ReservationListItem | null }>({
    open: false,
    reservation: null,
  });
  const [viewingId, setViewingId] = React.useState<string | null>(null);
  const [cancelling, setCancelling] = React.useState<ReservationListItem | null>(null);
  const [cancelLoading, setCancelLoading] = React.useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: RESERVATIONS_QUERY_KEY,
    queryFn: () => api.get<{ reservations: ReservationListItem[] }>("/api/reservations"),
  });

  async function handleCancel() {
    if (!cancelling) return;
    setCancelLoading(true);
    try {
      await api.post(`/api/reservations/${cancelling.id}/cancel`);
      toast.success("Reservation cancelled.");
      setCancelling(null);
      await queryClient.invalidateQueries({ queryKey: RESERVATIONS_QUERY_KEY });
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Couldn't cancel this reservation. Please try again.";
      toast.error(message);
    } finally {
      setCancelLoading(false);
    }
  }

  if (isLoading) {
    return (
      <Card className="space-y-3 p-6">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </Card>
    );
  }

  if (isError) {
    return (
      <Card className="p-6">
        <PageError
          description="Couldn't load reservations."
          action={
            <Button variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          }
        />
      </Card>
    );
  }

  const reservations = data?.reservations ?? [];

  if (reservations.length === 0) {
    return (
      <Card className="p-6">
        <EmptyState
          icon={<CalendarCheck />}
          title="No reservations yet"
          description="Create your first reservation to start booking guests into rooms."
        />
      </Card>
    );
  }

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Guest</TableHead>
            <TableHead>Room</TableHead>
            <TableHead>Room Type</TableHead>
            <TableHead>Check-in</TableHead>
            <TableHead>Check-out</TableHead>
            <TableHead>Nights</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Total</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {reservations.map((reservation) => {
            const editable = CANCELLABLE_STATUSES.has(reservation.status);
            return (
              <TableRow key={reservation.id}>
                <TableCell>{reservation.guestName}</TableCell>
                <TableCell>{reservation.roomNumber}</TableCell>
                <TableCell>{reservation.roomType.name}</TableCell>
                <TableCell>{formatCalendarDate(reservation.checkInDate)}</TableCell>
                <TableCell>{formatCalendarDate(reservation.checkOutDate)}</TableCell>
                <TableCell>{reservation.totalNights}</TableCell>
                <TableCell>
                  <Badge variant={RESERVATION_STATUS_VARIANT[reservation.status]} dot>
                    {RESERVATION_STATUS_LABEL[reservation.status]}
                  </Badge>
                </TableCell>
                <TableCell>{formatBDT(reservation.totalAmount)}</TableCell>
                <TableCell>
                  <div className="flex items-center justify-end gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      icon={<Eye />}
                      onClick={() => setViewingId(reservation.id)}
                    >
                      View
                    </Button>
                    {editable && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          icon={<Pencil />}
                          onClick={() => setEditing({ open: true, reservation })}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          icon={<XCircle />}
                          onClick={() => setCancelling(reservation)}
                        >
                          Cancel
                        </Button>
                      </>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      <ReservationFormDialog
        open={editing.open}
        reservation={editing.reservation}
        onOpenChange={(open) => setEditing((prev) => ({ ...prev, open }))}
      />

      <ReservationDetailDialog
        open={viewingId !== null}
        reservationId={viewingId}
        onOpenChange={(open) => !open && setViewingId(null)}
      />

      <ConfirmModal
        open={cancelling !== null}
        onOpenChange={(open) => !open && setCancelling(null)}
        title="Cancel reservation"
        description={
          cancelling ? `Cancel ${cancelling.guestName}'s reservation for Room ${cancelling.roomNumber}?` : undefined
        }
        confirmText="Cancel Reservation"
        destructive
        loading={cancelLoading}
        onConfirm={handleCancel}
      />
    </>
  );
}
