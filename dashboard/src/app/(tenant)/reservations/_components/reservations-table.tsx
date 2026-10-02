"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarCheck, Eye, Pencil, Wallet, UsersRound } from "lucide-react";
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
import { can } from "@/lib/tenant/access";
import { RESERVATIONS_QUERY_KEY } from "./reservations-query";
import { ReservationFormDialog } from "./reservation-form-dialog";
import { ReservationDetailDialog } from "./reservation-detail-dialog";
import { Badge } from "@/components/ui/badge";
import { ROOM_STATUS_LABEL, ROOM_STATUS_VARIANT } from "@/app/(tenant)/rooms/_components/room-status";
import { ReservationStatusControl } from "./reservation-status-control";
import { FolioDialog } from "./folio-dialog";
import { canReadBilling } from "@/lib/billing";
import { isRoomReadyForCheckIn } from "./reservation-lifecycle";
import type { ReservationListItem } from "./types";
import { IconButton } from "@/components/ui/icon-button";
import { useT } from "@/lib/i18n/provider";

const CANCELLABLE_STATUSES = new Set(["PENDING", "CONFIRMED"]);


export function ReservationsTable({ access }: { access: TenantContext["access"] }) {
  const t = useT();
  const canEditStatus = can(access, "reservations.manage");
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
          description={t("Couldn't load reservations.")}
          action={
            <Button variant="outline" onClick={() => refetch()}>
              {t("Retry")}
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
          title={t("No reservations yet")}
          description={t("Create your first reservation to start booking guests into rooms.")}
        />
      </Card>
    );
  }

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("Guest")}</TableHead>
            <TableHead>{t("Room")}</TableHead>
            <TableHead>{t("Room Type")}</TableHead>
            <TableHead>{t("Check-in")}</TableHead>
            <TableHead>{t("Check-out")}</TableHead>
            <TableHead>{t("Nights")}</TableHead>
            <TableHead>{t("Status")}</TableHead>
            <TableHead>{t("Total")}</TableHead>
            <TableHead className="text-right">{t("Actions")}</TableHead>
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
                        title={t("Room must be Clean or Inspected before check-in")}
                      >
                        {t(ROOM_STATUS_LABEL[reservation.roomStatus])}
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
                    <IconButton label={t("View details")} icon={<Eye />} onClick={() => setViewingId(reservation.id)} />
                    {showFolio && (
                      <IconButton label={t("Open folio")} icon={<Wallet />} onClick={() => setFolioId(reservation.id)} />
                    )}
                    {/* Keep the slot when there's nothing to edit so icons line up across rows. */}
                    {editable ? (
                      <IconButton label={t("Edit")} icon={<Pencil />} onClick={() => setEditing({ open: true, reservation })} />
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
