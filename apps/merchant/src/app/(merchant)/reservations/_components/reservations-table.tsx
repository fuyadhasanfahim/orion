"use client";

import { TablePagination, paginationQuery, useTablePagination, type PageMeta } from "@orion/ui/pagination";
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarCheck, Eye, Pencil, Wallet, UsersRound } from "lucide-react";
import { Card } from "@orion/ui/card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@orion/ui/table";
import { EmptyState } from "@orion/ui/empty-state";
import { Skeleton } from "@orion/ui/skeleton";
import { PageError } from "@orion/ui/alert";
import { Button } from "@orion/ui/button";
import { api } from "@orion/shared/api/client";
import { formatBDT } from "@orion/shared/format-currency";
import { formatCalendarDate } from "@orion/shared/format-date";
import type { TenantContext } from "@/lib/tenant/context";
import { can } from "@/lib/tenant/access";
import { RESERVATIONS_QUERY_KEY } from "./reservations-query";
import { ReservationFormDialog } from "./reservation-form-dialog";
import { ReservationDetailDialog } from "./reservation-detail-dialog";
import { Badge } from "@orion/ui/badge";
import { ROOM_STATUS_LABEL, ROOM_STATUS_VARIANT } from "@/app/(merchant)/rooms/_components/room-status";
import { ReservationStatusControl } from "./reservation-status-control";
import { FolioDialog } from "./folio-dialog";
import { canReadBilling } from "@orion/shared/billing";
import { isRoomReadyForCheckIn } from "./reservation-lifecycle";
import type { ReservationListItem } from "./types";
import { IconButton } from "@orion/ui/icon-button";

const CANCELLABLE_STATUSES = new Set(["PENDING", "CONFIRMED"]);


export function ReservationsTable({ access }: { access: TenantContext["access"] }) {
  const canEditStatus = can(access, "reservations.manage");
  const [editing, setEditing] = React.useState<{ open: boolean; reservation: ReservationListItem | null }>({
    open: false,
    reservation: null,
  });
  const [viewingId, setViewingId] = React.useState<string | null>(null);
  const [folioId, setFolioId] = React.useState<string | null>(null);
  const showFolio = canReadBilling(access);

  const pagination = useTablePagination();
  const { page, pageSize } = pagination;
  const { data, isLoading, isError, refetch, isPlaceholderData } = useQuery({
    queryKey: [...RESERVATIONS_QUERY_KEY, { page, pageSize }],
    queryFn: () => api.get<{ reservations: ReservationListItem[]; pagination: PageMeta }>(`/api/reservations?${paginationQuery(page, pageSize)}`),
    placeholderData: (previous) => previous,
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
                <TableCell>
                  {reservation.guestName}
                  {reservation.group && (
                    <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                      <UsersRound className="size-3" /> {reservation.group.name}
                    </span>
                  )}
                </TableCell>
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
                  <div className="flex items-center justify-end gap-1">
                    <IconButton label="View details" icon={<Eye />} onClick={() => setViewingId(reservation.id)} />
                    {showFolio && (
                      <IconButton label="Open folio" icon={<Wallet />} onClick={() => setFolioId(reservation.id)} />
                    )}
                    {/* Keep the slot when there's nothing to edit so icons line up across rows. */}
                    {editable ? (
                      <IconButton label="Edit" icon={<Pencil />} onClick={() => setEditing({ open: true, reservation })} />
                    ) : (
                      <span className="size-8" aria-hidden="true" />
                    )}
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <TablePagination state={pagination} meta={data?.pagination} busy={isPlaceholderData} />

      <ReservationFormDialog
        open={editing.open}
        reservation={editing.reservation}
        onOpenChange={(open) => setEditing((prev) => ({ ...prev, open }))}
      />

      <ReservationDetailDialog
        open={viewingId !== null}
        reservationId={viewingId}
        onOpenChange={(open) => !open && setViewingId(null)}
        canManage={canEditStatus}
        onOpenFolio={showFolio && viewingId ? () => {
          setFolioId(viewingId);
          setViewingId(null);
        } : undefined}
      />
      <FolioDialog
        reservationId={folioId}
        onOpenChange={(open) => !open && setFolioId(null)}
        canBill={can(access, "billing.manage")}
        canVoid={can(access, "billing.void")}
        canDiscount={can(access, "billing.discount")}
      />
    </>
  );
}
