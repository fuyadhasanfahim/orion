"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Plus, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PageError } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { formatCalendarDate, todayBusinessDate } from "@/lib/format-date";
import { can } from "@/lib/tenant/access";
import type { TenantContext } from "@/lib/tenant/context";
import { RESERVATIONS_QUERY_KEY } from "@/app/(tenant)/reservations/_components/reservations-query";
import { ReservationFormDialog } from "@/app/(tenant)/reservations/_components/reservation-form-dialog";
import { ReservationDetailDialog } from "@/app/(tenant)/reservations/_components/reservation-detail-dialog";
import { RESERVATION_STATUS_LABEL } from "@/app/(tenant)/reservations/_components/reservation-status";
import type { ReservationStatus } from "@/app/(tenant)/reservations/_components/types";
import { useT } from "@/lib/i18n/provider";

interface CalendarData {
  from: string;
  to: string;
  rooms: { id: string; roomNumber: string; floor: number; status: string; roomType: { id: string; name: string } }[];
  stays: {
    id: string;
    roomId: string;
    guestName: string;
    status: ReservationStatus;
    checkInDate: string;
    checkOutDate: string;
  }[];
  blocks: { id: string; roomId: string; startDate: string; endDate: string; reason: string }[];
}

const DAYS = 14;
const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Calendar dates stay YYYY-MM-DD strings; UTC math never shifts the day.
function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

const STAY_TONE: Record<ReservationStatus, string> = {
  PENDING: "border-warning/40 bg-warning/15 text-warning",
  CONFIRMED: "border-accent/40 bg-accent/15 text-accent",
  CHECKED_IN: "border-success/40 bg-success/15 text-success",
  CHECKED_OUT: "border-border bg-muted text-muted-foreground",
  CANCELLED: "",
  NO_SHOW: "",
};

export function CalendarPageClient({ access }: { access: TenantContext["access"] }) {
  const t = useT();
  const today = todayBusinessDate();
  const canBook = can(access, "reservations.manage");
  // Start a day back so last night's arrivals are still in view.
  const [from, setFrom] = React.useState(() => addDays(today, -1));
  const [prefill, setPrefill] = React.useState<{ roomId: string; checkInDate: string; checkOutDate: string }>();
  const [formOpen, setFormOpen] = React.useState(false);
  const [detailId, setDetailId] = React.useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    // Under the reservations key, so any booking change refreshes the calendar.
    queryKey: [...RESERVATIONS_QUERY_KEY, "calendar", from],
    queryFn: () => api.get<CalendarData>(`/api/reservations/calendar?from=${from}&days=${DAYS}`),
    placeholderData: (previous) => previous,
  });

  const days = Array.from({ length: DAYS }, (_, i) => addDays(from, i));
  const col = (date: string) => days.indexOf(date) + 1;
  // A stay/block's columns, clipped to the window. End is exclusive.
  const span = (start: string, end: string) => ({
    gridColumnStart: start < from ? 1 : col(start),
    gridColumnEnd: end > addDays(from, DAYS - 1) ? DAYS + 1 : col(end),
  });

  const rooms = data?.rooms ?? [];
  const stays = data?.stays ?? [];
  const blocks = data?.blocks ?? [];
  const holds = (roomId: string, date: string) =>
    stays.some(
      (s) => s.roomId === roomId && s.status !== "CHECKED_OUT" && s.checkInDate <= date && date < s.checkOutDate,
    ) || blocks.some((b) => b.roomId === roomId && b.startDate <= date && date < b.endDate);
  const freeOn = (date: string) => rooms.filter((r) => r.status !== "OUT_OF_SERVICE" && !holds(r.id, date)).length;

  function book(roomId: string, date: string) {
    setPrefill({ roomId, checkInDate: date, checkOutDate: addDays(date, 1) });
    setFormOpen(true);
  }

  const columns = { gridTemplateColumns: `repeat(${DAYS}, minmax(2.75rem, 1fr))` };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">{t("Availability")}</h1>
          <p className="text-sm text-muted-foreground">
            Which room is free on which night. {canBook && "Click an empty night to book it."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" aria-label={t("Previous week")} onClick={() => setFrom(addDays(from, -7))}>
            <ChevronLeft />
          </Button>
          <Button variant="outline" onClick={() => setFrom(addDays(today, -1))}>
            {t("Today")}
          </Button>
          <Button variant="outline" size="icon" aria-label={t("Next week")} onClick={() => setFrom(addDays(from, 7))}>
            <ChevronRight />
          </Button>
          {canBook && (
            <Button
              icon={<Plus />}
              onClick={() => {
                setPrefill(undefined);
                setFormOpen(true);
              }}
            >
              {t("New Reservation")}
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {(["PENDING", "CONFIRMED", "CHECKED_IN", "CHECKED_OUT"] as const).map((s) => (
          <span key={s} className="flex items-center gap-1.5">
            <span className={cn("size-3 rounded-sm border", STAY_TONE[s])} />
            {t(RESERVATION_STATUS_LABEL[s])}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-sm border border-destructive/40 bg-destructive/15" />
          {t("Maintenance")}
        </span>
      </div>

      {isLoading ? (
        <Skeleton className="h-96 w-full" />
      ) : isError ? (
        <Card className="p-6">
          <PageError
            description={t("Couldn't load the calendar.")}
            action={
              <Button variant="outline" onClick={() => refetch()}>
                {t("Retry")}
              </Button>
            }
          />
        </Card>
      ) : rooms.length === 0 ? (
        <Card className="p-6">
          <EmptyState title={t("No rooms yet")} description={t("Add rooms to see their availability here.")} />
        </Card>
      ) : (
        <Card className="overflow-x-auto p-0">
          <div className="min-w-max">
            {/* Day header */}
            <div className="flex border-b border-border">
              <div className="sticky left-0 z-20 w-36 shrink-0 border-r border-border bg-surface px-3 py-2 text-xs font-medium text-muted-foreground">
                {formatCalendarDate(from)} – {formatCalendarDate(addDays(from, DAYS - 1))}
              </div>
              <div className="grid flex-1" style={columns}>
                {days.map((date) => (
                  <div
                    key={date}
                    className={cn(
                      "border-r border-border px-1 py-1.5 text-center text-xs last:border-r-0",
                      weekday(date) >= 5 && "bg-muted/50",
                      date === today && "bg-accent/10 font-semibold text-accent",
                    )}
                  >
                    <div className="text-[10px] uppercase text-muted-foreground">{WEEKDAY[weekday(date)]}</div>
                    <div className="tabular-nums">{Number(date.slice(8))}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* One row per room */}
            {rooms.map((room) => (
              <div key={room.id} className="flex border-b border-border last:border-b-0">
                <div className="sticky left-0 z-20 w-36 shrink-0 border-r border-border bg-surface px-3 py-2">
                  <p className="text-sm font-medium text-foreground">{room.roomNumber}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {room.roomType.name}
                    {room.status === "OUT_OF_SERVICE" && " · out of service"}
                  </p>
                </div>
                <div className="grid flex-1" style={columns}>
                  {days.map((date, i) => {
                    const free = canBook && !holds(room.id, date) && room.status !== "OUT_OF_SERVICE";
                    return (
                      <button
                        key={date}
                        type="button"
                        disabled={!free}
                        aria-label={free ? `Book room ${room.roomNumber} on ${formatCalendarDate(date)}` : undefined}
                        onClick={() => book(room.id, date)}
                        style={{ gridColumn: i + 1, gridRow: 1 }}
                        className={cn(
                          "h-12 border-r border-border last:border-r-0 outline-none",
                          weekday(date) >= 5 && "bg-muted/50",
                          date === today && "bg-accent/5",
                          free && "hover:bg-accent/10 focus-visible:bg-accent/10",
                        )}
                      />
                    );
                  })}
                  {blocks
                    .filter((b) => b.roomId === room.id)
                    .map((b) => (
                      <div
                        key={b.id}
                        title={`Maintenance: ${b.reason} (${formatCalendarDate(b.startDate)} – ${formatCalendarDate(b.endDate)})`}
                        style={{ ...span(b.startDate, b.endDate), gridRow: 1 }}
                        className="pointer-events-auto z-10 m-1 flex items-center gap-1 overflow-hidden rounded-md border border-destructive/40 bg-destructive/15 px-1.5 text-xs text-destructive"
                      >
                        <Wrench className="size-3 shrink-0" />
                        <span className="truncate">{b.reason}</span>
                      </div>
                    ))}
                  {stays
                    .filter((s) => s.roomId === room.id)
                    .map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setDetailId(s.id)}
                        title={`${s.guestName} · ${t(RESERVATION_STATUS_LABEL[s.status])} · ${formatCalendarDate(s.checkInDate)} → ${formatCalendarDate(s.checkOutDate)}`}
                        style={{ ...span(s.checkInDate, s.checkOutDate), gridRow: 1 }}
                        className={cn(
                          "z-10 m-1 truncate rounded-md border px-1.5 text-left text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          STAY_TONE[s.status],
                          s.checkInDate < from && "rounded-l-none border-l-0",
                          s.checkOutDate > addDays(from, DAYS - 1) && "rounded-r-none border-r-0",
                        )}
                      >
                        {s.guestName}
                      </button>
                    ))}
                </div>
              </div>
            ))}

            {/* Free rooms per night */}
            <div className="flex border-t border-border bg-surface-muted">
              <div className="sticky left-0 z-20 w-36 shrink-0 border-r border-border bg-surface-muted px-3 py-2 text-xs font-medium text-muted-foreground">
                {t("Free rooms")}
              </div>
              <div className="grid flex-1" style={columns}>
                {days.map((date) => {
                  const free = freeOn(date);
                  return (
                    <div
                      key={date}
                      className={cn(
                        "border-r border-border py-2 text-center text-xs font-semibold tabular-nums last:border-r-0",
                        free === 0 ? "text-destructive" : "text-foreground",
                      )}
                    >
                      {free}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </Card>
      )}

      <ReservationFormDialog open={formOpen} reservation={null} prefill={prefill} onOpenChange={setFormOpen} />
      <ReservationDetailDialog
        open={detailId !== null}
        reservationId={detailId}
        onOpenChange={(open) => !open && setDetailId(null)}
        canManage={canBook}
      />
    </div>
  );
}
