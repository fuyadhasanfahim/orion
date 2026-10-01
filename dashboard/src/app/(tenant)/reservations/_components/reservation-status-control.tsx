"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge, badgeVariants } from "@/components/ui/badge";
import { Dropdown, DropdownTrigger, DropdownContent, DropdownItem } from "@/components/ui/dropdown";
import { Spinner } from "@/components/ui/spinner";
import { ConfirmModal } from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { formatCalendarDate, todayBusinessDate } from "@/lib/format-date";
import { formatMoney } from "@/lib/format-currency";
import { INVOICES_QUERY_KEY, OPEN_FOLIOS_QUERY_KEY, folioQueryKey, type Folio } from "@/lib/billing";
import { ROOMS_QUERY_KEY } from "@/app/(tenant)/rooms/_components/rooms-query";
import { HOUSEKEEPING_QUERY_KEY } from "@/app/(tenant)/housekeeping/_components/housekeeping-query";
import { ROOM_STATUS_LABEL } from "@/app/(tenant)/rooms/_components/room-status";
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
import { STATS_QUERY_KEY } from "@/app/(tenant)/_components/page-stats";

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

  // Check-out confirms against the live folio so an unpaid balance is never
  // missed at the desk. Not a hard block: company/city-ledger stays settle later.
  const { data: checkoutFolio, isLoading: checkoutFolioLoading } = useQuery({
    queryKey: folioQueryKey(reservation.id),
    queryFn: () => api.get<Folio>(`/api/billing/reservations/${reservation.id}/folio`),
    enabled: confirmAction === "check-out",
  });
  const checkoutBalance = checkoutFolio ? Number(checkoutFolio.totals.balance) : 0;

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
                  if (DESTRUCTIVE_LIFECYCLE_ACTIONS.has(action) || action === "check-out") {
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
        </DropdownContent>
      </Dropdown>

      <ConfirmModal
        open={confirmAction !== null}
        onOpenChange={(open) => !open && setConfirmAction(null)}
        title={confirmAction ? LIFECYCLE_CONFIRM_COPY[confirmAction]!.title : ""}
        description={
          confirmAction === "check-out"
            ? checkoutFolioLoading
              ? "Checking the folio balance…"
              : checkoutBalance > 0
                ? `${formatMoney(String(checkoutBalance))} is still unpaid. Collect it in the folio first, or check out anyway if it's billed to a company.`
                : "The folio is settled. The room will be marked Dirty for housekeeping."
            : confirmAction
              ? LIFECYCLE_CONFIRM_COPY[confirmAction]!.description
              : undefined
        }
        confirmText={
          confirmAction === "check-out" && checkoutBalance > 0
            ? "Check out anyway"
            : confirmAction
              ? LIFECYCLE_ACTION_LABEL[confirmAction]
              : "Confirm"
        }
        destructive={confirmAction !== null && DESTRUCTIVE_LIFECYCLE_ACTIONS.has(confirmAction)}
        loading={(confirmAction !== null && pendingAction === confirmAction) || (confirmAction === "check-out" && checkoutFolioLoading)}
        onConfirm={() => confirmAction && runAction(confirmAction)}
      />
    </>
  );
}
