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
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { formatBDT } from "@/lib/format-currency";
import { formatCalendarDate, formatDateTime } from "@/lib/format-date";
import { RESERVATION_STATUS_LABEL, RESERVATION_STATUS_VARIANT } from "./reservation-status";
import type { ReservationDetail } from "./types";
import { ROOM_STATUS_LABEL } from "@/app/(tenant)/rooms/_components/room-status";

/** "৳5,000" when every night costs the same, else "৳5,000 – ৳8,000". */
function describeRates(rates: string[]): string {
  if (rates.length === 0) return "—";
  const nums = rates.map(Number);
  const [min, max] = [Math.min(...nums), Math.max(...nums)];
  return min === max ? formatBDT(String(min)) : `${formatBDT(String(min))} – ${formatBDT(String(max))}`;
}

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
  const { data, isLoading } = useQuery({
    queryKey: ["reservations", reservationId],
    queryFn: () => api.get<ReservationDetail>(`/api/reservations/${reservationId}`),
    enabled: open && reservationId !== null,
  });

  return (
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
              <Field label="Room Status" value={ROOM_STATUS_LABEL[data.roomStatus]} />
              <Field label="Nights" value={data.totalNights} />
              <Field label="Check-in" value={formatCalendarDate(data.checkInDate)} />
              <Field label="Check-out" value={formatCalendarDate(data.checkOutDate)} />
              <Field label="Nightly Rate" value={describeRates(data.nightlyRates)} />
              {data.ratePlan && <Field label="Rate Plan" value={data.ratePlan.name} />}
              <Field label="Total" value={formatBDT(data.totalAmount)} />
              <Field label="Created" value={formatDateTime(data.createdAt)} />
              {data.notes && <Field label="Notes" value={data.notes} />}
            </dl>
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
