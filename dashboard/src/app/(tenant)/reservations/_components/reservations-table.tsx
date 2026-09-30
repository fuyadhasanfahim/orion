"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarCheck, Eye, Pencil, Wallet } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { PageError } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { formatBDT } from "@/lib/format-currency";
import { formatCalendarDate } from "@/lib/format-date";
import type { TenantContext } from "@/lib/tenant/context";
import { hasTenantRole } from "@/lib/tenant/access";
import { RESERVATIONS_QUERY_KEY } from "./reservations-query";
import { ReservationFormDialog } from "./reservation-form-dialog";
import { ReservationDetailDialog } from "./reservation-detail-dialog";
import { Badge } from "@/components/ui/badge";
import { ROOM_STATUS_LABEL, ROOM_STATUS_VARIANT } from "@/app/(tenant)/rooms/_components/room-status";
import { ReservationStatusControl } from "./reservation-status-control";
import { FolioDialog } from "./folio-dialog";
import { BILLING_ROLES, BILLING_VOID_ROLES, canReadBilling } from "@/lib/billing";
import { isRoomReadyForCheckIn } from "./reservation-lifecycle";
import type { ReservationListItem } from "./types";

const CANCELLABLE_STATUSES = new Set(["PENDING", "CONFIRMED"]);

// Mirrors the server's RESERVATION_MUTATION_ROLES (require-tenant-context.ts)
// — UI hint only, the backend re-checks every request.
const RESERVATION_STATUS_MUTATION_ROLES = ["OWNER", "ADMIN", "MANAGER", "RECEPTIONIST"];

export function ReservationsTable({ access }: { access: TenantContext["access"] }) {
  const canEditStatus = hasTenantRole(access, RESERVATION_STATUS_MUTATION_ROLES);
  const [editing, setEditing] = React.useState<{ open: boolean; reservation: ReservationListItem | null }>({
    open: false,
    reservation: null,
  });
  const [viewingId, setViewingId] = React.useState<string | null>(null);
  const [folioId, setFolioId] = React.useState<string | null>(null);
  const showFolio = canReadBilling(access);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: RESERVATIONS_QUERY_KEY,
    queryFn: () => api.get<{ reservations: ReservationListItem[] }>("/api/reservations"),
  });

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
                <TableCell>
                  <div className="flex items-center gap-2">
                    {reservation.roomNumber}
                    {/* Only upcoming arrivals care whether the room is ready yet. */}
                    {reservation.status === "CONFIRMED" && !isRoomReadyForCheckIn(reservation.roomStatus) && (
                      <Badge
                        variant={ROOM_STATUS_VARIANT[reservation.roomStatus]}
                        title="Room must be Clean or Inspected before check-in"
                      >
                        {ROOM_STATUS_LABEL[reservation.roomStatus]}
                      </Badge>
                    )}
                  </div>
                </TableCell>
                <TableCell>{reservation.roomType.name}</TableCell>
                <TableCell>{formatCalendarDate(reservation.checkInDate)}</TableCell>
                <TableCell>{formatCalendarDate(reservation.checkOutDate)}</TableCell>
                <TableCell>{reservation.totalNights}</TableCell>
                <TableCell>
                  <ReservationStatusControl reservation={reservation} canEdit={canEditStatus} />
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
                    {showFolio && (
                      <Button
                        variant="outline"
                        size="sm"
                        icon={<Wallet />}
                        onClick={() => setFolioId(reservation.id)}
                      >
                        Folio
                      </Button>
                    )}
                    {editable && (
                      <Button
                        variant="outline"
                        size="sm"
                        icon={<Pencil />}
                        onClick={() => setEditing({ open: true, reservation })}
                      >
                        Edit
                      </Button>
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
      <FolioDialog
        reservationId={folioId}
        onOpenChange={(open) => !open && setFolioId(null)}
        canBill={hasTenantRole(access, BILLING_ROLES)}
        canVoid={hasTenantRole(access, BILLING_VOID_ROLES)}
      />
    </>
  );
}
