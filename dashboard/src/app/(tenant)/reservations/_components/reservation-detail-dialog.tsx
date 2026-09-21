"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/api";
import { formatBDT } from "@/lib/format-currency";
import { formatCalendarDate, formatDateTime } from "@/lib/format-date";
import { RESERVATIONS_QUERY_KEY } from "./reservations-query";
import { RESERVATION_STATUS_LABEL, RESERVATION_STATUS_VARIANT } from "./reservation-status";
import type { ReservationDetail, ReservationStatus } from "./types";

// Server is authoritative on the actual transitions (see reservation.service.ts);
// this only decides which buttons are worth offering for the current status.
type LifecycleAction = "confirm" | "check-in" | "check-out" | "cancel" | "no-show";

const LIFECYCLE_ACTIONS_BY_STATUS: Record<ReservationStatus, LifecycleAction[]> = {
  PENDING: ["confirm", "cancel", "no-show"],
  CONFIRMED: ["check-in", "cancel", "no-show"],
  CHECKED_IN: ["check-out"],
  CHECKED_OUT: [],
  CANCELLED: [],
  NO_SHOW: [],
};

const LIFECYCLE_ACTION_LABEL: Record<LifecycleAction, string> = {
  confirm: "Confirm",
  "check-in": "Check in",
  "check-out": "Check out",
  cancel: "Cancel reservation",
  "no-show": "Mark as no-show",
};

// Actions with real business consequences get a confirmation dialog; simple
// forward progress (confirm/check-in/check-out) doesn't need one.
const CONFIRM_COPY: Partial<Record<LifecycleAction, { title: string; description: string }>> = {
  cancel: {
    title: "Cancel reservation?",
    description: "This will release the room for future bookings.",
  },
  "no-show": {
    title: "Mark reservation as no-show?",
    description: "This will release the room for future bookings.",
  },
};

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="text-sm text-foreground">{value}</dd>
    </div>
  );
}

export function ReservationDetailDialog({
  open,
  onOpenChange,
  reservationId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reservationId: string | null;
}) {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["reservations", reservationId],
    queryFn: () => api.get<ReservationDetail>(`/api/reservations/${reservationId}`),
    enabled: open && reservationId !== null,
  });

  const [pendingAction, setPendingAction] = React.useState<LifecycleAction | null>(null);
  const [confirmAction, setConfirmAction] = React.useState<LifecycleAction | null>(null);

  async function runAction(action: LifecycleAction) {
    if (!reservationId) return;
    setPendingAction(action);
    try {
      await api.post(`/api/reservations/${reservationId}/${action}`);
      toast.success("Reservation updated.");
      setConfirmAction(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: RESERVATIONS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ["reservations", reservationId] }),
      ]);
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Couldn't update this reservation. Please try again.";
      toast.error(message);
    } finally {
      setPendingAction(null);
    }
  }

  const availableActions = data ? LIFECYCLE_ACTIONS_BY_STATUS[data.status] : [];

  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="default">
        <DialogHeader>
          <DialogTitle>Reservation details</DialogTitle>
          <DialogDescription>Guest, room, and stay information.</DialogDescription>
        </DialogHeader>

        <DialogBody>
          {isLoading || !data ? (
            <div className="space-y-3">
              <Skeleton className="h-6 w-full" />
              <Skeleton className="h-6 w-full" />
              <Skeleton className="h-6 w-full" />
            </div>
          ) : (
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Guest" value={data.guestName} />
              <Field
                label="Status"
                value={
                  <Badge variant={RESERVATION_STATUS_VARIANT[data.status]} dot>
                    {RESERVATION_STATUS_LABEL[data.status]}
                  </Badge>
                }
              />
              <Field label="Email" value={data.guestEmail ?? "—"} />
              <Field label="Phone" value={data.guestPhone} />
              <Field label="Room" value={`${data.roomNumber} · ${data.roomType.name}`} />
              <Field label="Nights" value={data.totalNights} />
              <Field label="Check-in" value={formatCalendarDate(data.checkInDate)} />
              <Field label="Check-out" value={formatCalendarDate(data.checkOutDate)} />
              <Field label="Nightly Rate" value={formatBDT(data.nightlyRate)} />
              <Field label="Total" value={formatBDT(data.totalAmount)} />
              <Field label="Created" value={formatDateTime(data.createdAt)} />
              {data.notes && <Field label="Notes" value={data.notes} />}
            </dl>
          )}

          {data && availableActions.length > 0 && (
            <div className="mt-4 space-y-2 border-t border-border pt-4">
              <p className="text-xs font-medium text-muted-foreground">Actions</p>
              <div className="flex flex-wrap gap-2">
                {availableActions.map((action) => (
                  <Button
                    key={action}
                    type="button"
                    variant={action === "cancel" || action === "no-show" ? "outline" : "default"}
                    size="sm"
                    loading={pendingAction === action}
                    disabled={pendingAction !== null && pendingAction !== action}
                    onClick={() =>
                      CONFIRM_COPY[action] ? setConfirmAction(action) : runAction(action)
                    }
                  >
                    {LIFECYCLE_ACTION_LABEL[action]}
                  </Button>
                ))}
              </div>
            </div>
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

      <ConfirmModal
        open={confirmAction !== null}
        onOpenChange={(nextOpen) => !nextOpen && setConfirmAction(null)}
        title={confirmAction ? CONFIRM_COPY[confirmAction]!.title : ""}
        description={confirmAction ? CONFIRM_COPY[confirmAction]!.description : undefined}
        confirmText={confirmAction ? LIFECYCLE_ACTION_LABEL[confirmAction] : "Confirm"}
        destructive
        loading={pendingAction === confirmAction}
        onConfirm={() => confirmAction && runAction(confirmAction)}
      />
    </>
  );
}
