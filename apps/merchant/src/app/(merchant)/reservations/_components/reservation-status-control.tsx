"use client";

import * as React from "react";
import { BedDouble, CalendarPlus, ChevronDown } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Badge, badgeVariants } from "@orion/ui/badge";
import {
  Dropdown,
  DropdownTrigger,
  DropdownContent,
  DropdownItem,
  DropdownSeparator,
} from "@orion/ui/dropdown";
import { Spinner } from "@orion/ui/spinner";
import { ConfirmModal } from "@orion/ui/modal";
import { toast } from "@orion/ui/toast";
import { api, ApiError } from "@orion/shared/api/client";
import { cn } from "@orion/shared/utils";
import { formatCalendarDate, todayBusinessDate } from "@orion/shared/format-date";
import { INVOICES_QUERY_KEY, OPEN_FOLIOS_QUERY_KEY, folioQueryKey } from "@orion/shared/billing";
import { ROOMS_QUERY_KEY } from "@/app/(merchant)/rooms/_components/rooms-query";
import { HOUSEKEEPING_QUERY_KEY } from "@/app/(merchant)/housekeeping/_components/housekeeping-query";
import { ROOM_STATUS_LABEL } from "@/app/(merchant)/rooms/_components/room-status";
import { RESERVATIONS_QUERY_KEY } from "./reservations-query";
import { RESERVATION_STATUS_LABEL, RESERVATION_STATUS_VARIANT } from "./reservation-status";
import {
  LIFECYCLE_ACTIONS_BY_STATUS,
  LIFECYCLE_ACTION_LABEL,
  LIFECYCLE_CONFIRM_COPY,
  DESTRUCTIVE_LIFECYCLE_ACTIONS,
  isRoomReadyForCheckIn,
  type LifecycleAction,
} from "./reservation-lifecycle";
import type { ReservationListItem } from "./types";
import { CheckOutDialog, ExtendStayDialog, MoveRoomDialog } from "./stay-dialogs";
import { STATS_QUERY_KEY } from "@/app/(merchant)/_components/page-stats";

/**
 * Status badge that doubles as the reservation's lifecycle control: clicking
 * it opens a menu of only the actions valid for the current status
 * (reservation.service.ts's LIFECYCLE_TRANSITIONS remains authoritative —
 * this only decides what's worth offering). Cancel/No-show route through the
 * existing ConfirmModal since they're business-significant; the rest apply
 * immediately. Read-only users, and reservations with no valid next action,
 * get the plain non-interactive badge instead.
 */
export function ReservationStatusControl({
  reservation,
  canEdit,
}: {
  reservation: ReservationListItem;
  canEdit: boolean;
}) {
  const queryClient = useQueryClient();
  const [pendingAction, setPendingAction] = React.useState<LifecycleAction | null>(null);
  const [confirmAction, setConfirmAction] = React.useState<LifecycleAction | null>(null);

  const [stayDialog, setStayDialog] = React.useState<"check-out" | "extend" | "move" | null>(null);

  const badge = (
    <Badge variant={RESERVATION_STATUS_VARIANT[reservation.status]} dot>
      {RESERVATION_STATUS_LABEL[reservation.status]}
    </Badge>
  );

  const actions = LIFECYCLE_ACTIONS_BY_STATUS[reservation.status];
  if (!canEdit || actions.length === 0) return badge;

  async function runAction(action: LifecycleAction) {
    setPendingAction(action);
    try {
      await api.post(`/api/reservations/${reservation.id}/${action}`);
      toast.success("Reservation updated.");
      setConfirmAction(null);
      // Check-in/out also change the room side (check-out marks it DIRTY,
      // occupancy flips), so the room and housekeeping views refresh too.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: RESERVATIONS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: STATS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ROOMS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: HOUSEKEEPING_QUERY_KEY }),
        // Cancel/no-show drop the room charge from the folio.
        queryClient.invalidateQueries({ queryKey: folioQueryKey(reservation.id) }),
        queryClient.invalidateQueries({ queryKey: INVOICES_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: OPEN_FOLIOS_QUERY_KEY }),
      ]);
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Couldn't update this reservation. Please try again.";
      toast.error(message);
    } finally {
      setPendingAction(null);
    }
  }

  const busy = pendingAction !== null;
  // Mirrors the server's check-in guards (reservation.service.ts): arrival
  // day or later, and a Clean/Inspected room. First failing reason wins.
  const checkInBlockedReason =
    reservation.checkInDate > todayBusinessDate()
      ? `Arrives ${formatCalendarDate(reservation.checkInDate)}`
      : !isRoomReadyForCheckIn(reservation.roomStatus)
        ? `Room is ${ROOM_STATUS_LABEL[reservation.roomStatus].toLowerCase()} — not ready`
        : null;

  return (
    <>
      <Dropdown>
        <DropdownTrigger
          disabled={busy}
          className={cn(
            badgeVariants({ variant: RESERVATION_STATUS_VARIANT[reservation.status] }),
            "cursor-pointer outline-none transition-opacity hover:opacity-80",
            "focus-visible:ring-2 focus-visible:ring-ring",
            "disabled:cursor-not-allowed disabled:opacity-50",
          )}
          aria-label={`Change status for ${reservation.guestName}'s reservation (currently ${RESERVATION_STATUS_LABEL[reservation.status]})`}
        >
          {busy ? (
            <Spinner size="sm" className="size-3" />
          ) : (
            <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
          )}
          {RESERVATION_STATUS_LABEL[reservation.status]}
          <ChevronDown className="size-3" aria-hidden="true" />
        </DropdownTrigger>
        <DropdownContent align="start">
          {actions.map((action) => {
            // Offering check-in disabled (with the reason) beats a click
            // the server would refuse anyway.
            const blocked = action === "check-in" && checkInBlockedReason !== null;
            return (
              <DropdownItem
                key={action}
                destructive={DESTRUCTIVE_LIFECYCLE_ACTIONS.has(action)}
                disabled={busy || blocked}
                onSelect={() => {
                  if (action === "check-out") {
                    setStayDialog("check-out");
                  } else if (DESTRUCTIVE_LIFECYCLE_ACTIONS.has(action)) {
                    setConfirmAction(action);
                  } else {
                    void runAction(action);
                  }
                }}
              >
                {blocked ? (
                  <span className="flex flex-col">
                    <span>{LIFECYCLE_ACTION_LABEL[action]}</span>
                    <span className="text-xs text-muted-foreground">{checkInBlockedReason}</span>
                  </span>
                ) : (
                  LIFECYCLE_ACTION_LABEL[action]
                )}
              </DropdownItem>
            );
          })}
          {reservation.status === "CHECKED_IN" && (
            <>
              <DropdownSeparator />
              <DropdownItem disabled={busy} onSelect={() => setStayDialog("extend")}>
                <CalendarPlus /> Extend stay
              </DropdownItem>
              <DropdownItem disabled={busy} onSelect={() => setStayDialog("move")}>
                <BedDouble /> Move room
              </DropdownItem>
            </>
          )}
        </DropdownContent>
      </Dropdown>

      <ConfirmModal
        open={confirmAction !== null}
        onOpenChange={(open) => !open && setConfirmAction(null)}
        title={confirmAction ? LIFECYCLE_CONFIRM_COPY[confirmAction]!.title : ""}
        description={confirmAction ? LIFECYCLE_CONFIRM_COPY[confirmAction]!.description : undefined}
        confirmText={confirmAction ? LIFECYCLE_ACTION_LABEL[confirmAction] : "Confirm"}
        destructive
        loading={confirmAction !== null && pendingAction === confirmAction}
        onConfirm={() => confirmAction && runAction(confirmAction)}
      />

      <CheckOutDialog
        reservation={reservation}
        open={stayDialog === "check-out"}
        onOpenChange={(open) => !open && setStayDialog(null)}
      />
      <ExtendStayDialog
        reservation={reservation}
        open={stayDialog === "extend"}
        onOpenChange={(open) => !open && setStayDialog(null)}
      />
      <MoveRoomDialog
        reservation={reservation}
        open={stayDialog === "move"}
        onOpenChange={(open) => !open && setStayDialog(null)}
      />
    </>
  );
}
