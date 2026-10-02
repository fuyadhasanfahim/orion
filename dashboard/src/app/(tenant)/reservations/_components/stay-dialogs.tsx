"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BedDouble, CalendarPlus, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { FormField } from "@/components/ui/form-field";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/format-currency";
import { formatCalendarDate, todayBusinessDate } from "@/lib/format-date";
import { INVOICES_QUERY_KEY, OPEN_FOLIOS_QUERY_KEY, folioQueryKey, type Folio } from "@/lib/billing";
import { ROOMS_QUERY_KEY } from "@/app/(tenant)/rooms/_components/rooms-query";
import { HOUSEKEEPING_QUERY_KEY } from "@/app/(tenant)/housekeeping/_components/housekeeping-query";
import { ROOM_STATUS_LABEL } from "@/app/(tenant)/rooms/_components/room-status";
import { STATS_QUERY_KEY } from "@/app/(tenant)/_components/page-stats";
import { RESERVATIONS_QUERY_KEY } from "./reservations-query";
import { isRoomReadyForCheckIn } from "./reservation-lifecycle";
import type { ReservationListItem } from "./types";
import type { HousekeepingRoomItem } from "@/app/(tenant)/housekeeping/_components/types";
import { useStayQuote } from "@/app/(tenant)/rate-plans/_components/use-stay-quote";
import { useT } from "@/lib/i18n/provider";

function nightsBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

function shift(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Everything a stay change can affect: the stay, its room(s), its folio, stats. */
function useRefreshStay(reservationId: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [
        RESERVATIONS_QUERY_KEY,
        ROOMS_QUERY_KEY,
        HOUSEKEEPING_QUERY_KEY,
        STATS_QUERY_KEY,
        INVOICES_QUERY_KEY,
        OPEN_FOLIOS_QUERY_KEY,
        folioQueryKey(reservationId),
      ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );
}

function errorText(err: unknown, fallback: string) {
  return err instanceof ApiError ? err.message : fallback;
}

// ─── Check-out ──────────────────────────────────────────────────────────────

/**
 * Confirms a check-out against the live folio (unpaid balance warning) and,
 * when the guest leaves before the booked date, asks which nights to bill.
 */
export function CheckOutDialog({
  reservation,
  open,
  onOpenChange,
}: {
  reservation: ReservationListItem;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useT();
  const refresh = useRefreshStay(reservation.id);
  const [shortenStay, setShortenStay] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const { data: folio, isLoading } = useQuery({
    queryKey: folioQueryKey(reservation.id),
    queryFn: () => api.get<Folio>(`/api/billing/reservations/${reservation.id}/folio`),
    enabled: open,
  });

  const today = todayBusinessDate();
  const early = today < reservation.checkOutDate;
  const stayedNights = Math.max(1, nightsBetween(reservation.checkInDate, today));
  // Same rule as the server: today, but never before the first night ends.
  const shortenedTo = stayedNights === 1 ? shift(reservation.checkInDate, 1) : today;
  const bookedNights = reservation.totalNights;
  const balance = folio ? Number(folio.totals.balance) : 0;
  const invoiced = Boolean(folio?.invoice);

  async function checkOut() {
    setBusy(true);
    try {
      await api.post(`/api/reservations/${reservation.id}/check-out`, { shortenStay: early && shortenStay });
      toast.success(`${reservation.guestName} checked out. Room ${reservation.roomNumber} is marked dirty.`);
      await refresh();
      onOpenChange(false);
    } catch (err) {
      toast.error(errorText(err, "Couldn't check out. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Check out {reservation.guestName}?</DialogTitle>
          <DialogDescription>
            Room {reservation.roomNumber} · booked until {formatCalendarDate(reservation.checkOutDate)}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {early && (
            <div className="space-y-2">
              <p className="text-sm font-medium text-foreground">{t("Leaving early — what should we bill?")}</p>
              {(
                [
                  [true, `Nights stayed (${stayedNights})`, `Departure becomes ${formatCalendarDate(shortenedTo)}`],
                  [false, `Full booking (${bookedNights})`, "Keep the booked dates on the bill"],
                ] as const
              ).map(([value, label, hint]) => (
                <button
                  key={String(value)}
                  type="button"
                  role="radio"
                  aria-checked={shortenStay === value}
                  disabled={value && invoiced}
                  onClick={() => setShortenStay(value)}
                  className={cn(
                    "flex w-full flex-col rounded-lg border px-3 py-2 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
                    shortenStay === value ? "border-accent bg-accent/10" : "border-border hover:bg-muted/50",
                  )}
                >
                  <span className="text-sm font-medium text-foreground">{label}</span>
                  <span className="text-xs text-muted-foreground">{hint}</span>
                </button>
              ))}
              {invoiced && (
                <p className="text-xs text-muted-foreground">
                  {t("The invoice is already issued for the full stay — void it first to bill fewer nights.")}
                </p>
              )}
            </div>
          )}
          {isLoading ? (
            <Skeleton className="h-12 w-full" />
          ) : balance > 0 ? (
            <Alert variant="warning" title={`${formatMoney(String(balance))} unpaid`}>
              {early && shortenStay
                ? "The balance will be recalculated for the shorter stay. "
                : ""}
              Collect it in the folio first, or check out anyway if it&rsquo;s billed to a company.
            </Alert>
          ) : (
            <Alert variant="success" title={t("Folio settled")}>
              {t("The room will be marked dirty for housekeeping.")}
            </Alert>
          )}
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="ghost">
              {t("Cancel")}
            </Button>
          </DialogClose>
          <Button icon={<LogOut />} loading={busy} loadingText={t("Checking out…")} onClick={checkOut}>
            {balance > 0 && !(early && shortenStay) ? "Check out anyway" : "Check out"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Extend stay ────────────────────────────────────────────────────────────

export function ExtendStayDialog({
  reservation,
  open,
  onOpenChange,
}: {
  reservation: ReservationListItem;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useT();
  const refresh = useRefreshStay(reservation.id);
  const [date, setDate] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const minDate = shift(reservation.checkOutDate, 1);
  const extraNights = date ? nightsBetween(reservation.checkOutDate, date) : 0;
  // The added nights are priced now, by the same rules as a new booking.
  const { data: quote } = useStayQuote(
    extraNights > 0
      ? {
          roomId: reservation.roomId,
          checkInDate: reservation.checkOutDate,
          checkOutDate: date,
          ratePlanId: reservation.ratePlan?.id,
        }
      : null,
  );

  async function save() {
    setBusy(true);
    try {
      await api.patch(`/api/reservations/${reservation.id}`, { checkOutDate: date });
      toast.success(`Stay extended to ${formatCalendarDate(date)}.`);
      await refresh();
      setDate("");
      onOpenChange(false);
    } catch (err) {
      toast.error(errorText(err, "Couldn't extend the stay."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{t("Extend stay")}</DialogTitle>
          <DialogDescription>
            {reservation.guestName} · room {reservation.roomNumber} · currently until{" "}
            {formatCalendarDate(reservation.checkOutDate)}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <FormField label={t("New departure date")} required>
            <DatePicker value={date} onChange={setDate} minDate={minDate} />
          </FormField>
          {extraNights > 0 && (
            <p className="text-sm text-muted-foreground">
              +{extraNights} night{extraNights === 1 ? "" : "s"}
              {quote ? ` for ${formatMoney(quote.total)} at current rates` : ""} — the room must be free for those
              dates.
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="ghost">
              {t("Cancel")}
            </Button>
          </DialogClose>
          <Button icon={<CalendarPlus />} disabled={!date} loading={busy} loadingText={t("Saving…")} onClick={save}>
            {t("Extend")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Move room ──────────────────────────────────────────────────────────────

export function MoveRoomDialog({
  reservation,
  open,
  onOpenChange,
}: {
  reservation: ReservationListItem;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useT();
  const refresh = useRefreshStay(reservation.id);
  const [roomId, setRoomId] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  // The housekeeping list carries occupancy too, so occupied rooms can be
  // shown as unavailable rather than failing on submit.
  const { data, isLoading } = useQuery({
    queryKey: HOUSEKEEPING_QUERY_KEY,
    queryFn: () => api.get<{ rooms: HousekeepingRoomItem[] }>("/api/housekeeping/rooms?status=ALL"),
    enabled: open,
  });
  const rooms = (data?.rooms ?? []).filter((r) => r.room.id !== reservation.roomId);

  async function move() {
    setBusy(true);
    try {
      const updated = await api.post<{ roomNumber: string }>(`/api/reservations/${reservation.id}/move-room`, {
        roomId,
      });
      toast.success(`Moved to room ${updated.roomNumber}. Room ${reservation.roomNumber} is marked dirty.`);
      await refresh();
      setRoomId("");
      onOpenChange(false);
    } catch (err) {
      toast.error(errorText(err, "Couldn't move the guest."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Move to another room")}</DialogTitle>
          <DialogDescription>
            {reservation.guestName} is in room {reservation.roomNumber}. The nightly rates stay as booked — post an
            upgrade as a folio charge if needed.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : (
            <div role="radiogroup" aria-label={t("Room")} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {rooms.map(({ room, occupancy }) => {
                const ready = isRoomReadyForCheckIn(room.status) && !occupancy.occupied;
                const reason = occupancy.occupied ? "Occupied" : ROOM_STATUS_LABEL[room.status];
                return (
                  <button
                    key={room.id}
                    type="button"
                    role="radio"
                    aria-checked={roomId === room.id}
                    disabled={!ready}
                    title={ready ? undefined : `Unavailable — ${reason.toLowerCase()}`}
                    onClick={() => setRoomId(room.id)}
                    className={cn(
                      "flex flex-col rounded-lg border px-3 py-2 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-45",
                      roomId === room.id ? "border-accent bg-accent/10" : "border-border hover:bg-muted/50",
                    )}
                  >
                    <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                      <BedDouble className="size-3.5 text-muted-foreground" /> {room.roomNumber}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {room.roomType.name} · {ready ? "Ready" : reason}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            Only empty, clean or inspected rooms can take the guest; the room must also be free until{" "}
            {formatCalendarDate(reservation.checkOutDate)}.
          </p>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="ghost">
              {t("Cancel")}
            </Button>
          </DialogClose>
          <Button icon={<BedDouble />} disabled={!roomId} loading={busy} loadingText={t("Moving…")} onClick={move}>
            {t("Move guest")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
