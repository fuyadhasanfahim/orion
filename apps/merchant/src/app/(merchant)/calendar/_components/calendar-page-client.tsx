"use client";

import { useUrlFilters } from "@orion/ui/pagination";
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, GripVertical, Wrench } from "lucide-react";
import { Button } from "@orion/ui/button";
import { Card } from "@orion/ui/card";
import { Skeleton } from "@orion/ui/skeleton";
import { PageError } from "@orion/ui/alert";
import { EmptyState } from "@orion/ui/empty-state";
import { DatePicker } from "@orion/ui/date-picker";
import { FormField } from "@orion/ui/form-field";
import { toast } from "@orion/ui/toast";
import { api } from "@orion/shared/api/client";
import { canReadBilling } from "@orion/shared/billing";
import { cn } from "@orion/shared/utils";
import { formatCalendarDate, readCalendarDate, todayBusinessDate } from "@orion/shared/format-date";
import { can } from "@/lib/tenant/access";
import type { TenantContext } from "@/lib/tenant/context";
import { RESERVATIONS_QUERY_KEY } from "@/app/(merchant)/reservations/_components/reservations-query";
import { ReservationDetailDialog } from "@/app/(merchant)/reservations/_components/reservation-detail-dialog";
import { FolioDialog } from "@/app/(merchant)/reservations/_components/folio-dialog";
import { RESERVATION_STATUS_LABEL } from "@/app/(merchant)/reservations/_components/reservation-status";
import type { ReservationStatus } from "@/app/(merchant)/reservations/_components/types";
import { CalendarMoveDialog } from "./calendar-move-dialog";
import {
  addCalendarDays as addDays,
  canMoveStay,
  moveCheckOut,
  roomMoveIssue,
  type CalendarData,
  type CalendarMove,
  type CalendarRoom,
  type CalendarStay,
} from "./calendar-move";

const DAYS = 14;
const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

const STAY_TONE: Record<ReservationStatus, string> = {
  PENDING: "border-warning/40 bg-warning/15 text-warning",
  CONFIRMED: "border-accent/40 bg-accent/15 text-accent",
  CHECKED_IN: "border-success/40 bg-success/15 text-success",
  CHECKED_OUT: "border-border bg-muted text-muted-foreground",
  CANCELLED: "",
  NO_SHOW: "",
};

export function CalendarPageClient({ access, onBook }: {
  access: TenantContext["access"];
  onBook: (stay: { roomId: string; checkInDate: string; checkOutDate: string }) => void;
}) {
  const today = todayBusinessDate();
  const canBook = can(access, "reservations.manage");
  const { params, setParams } = useUrlFilters();
  const from = readCalendarDate(params.get("from")) ?? today;
  const to = addDays(from, DAYS - 1);
  const scrollArea = React.useRef<HTMLDivElement>(null);
  const [detailId, setDetailId] = React.useState<string | null>(null);
  const [folioId, setFolioId] = React.useState<string | null>(null);
  const [dragging, setDragging] = React.useState<CalendarStay | null>(null);
  const [hovered, setHovered] = React.useState<{ roomId: string; date: string; valid: boolean } | null>(null);
  const [move, setMove] = React.useState<CalendarMove | null>(null);

  const { data, isLoading, isError, refetch, isPlaceholderData } = useQuery({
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
  const detailStay = stays.find((stay) => stay.id === detailId);
  const holds = (roomId: string, date: string) =>
    stays.some(
      (s) => s.roomId === roomId && canMoveStay(s) && s.checkInDate <= date && date < s.checkOutDate,
    ) || blocks.some((b) => b.roomId === roomId && b.startDate <= date && date < b.endDate);
  const freeOn = (date: string) => rooms.filter((r) => r.status !== "OUT_OF_SERVICE" && !holds(r.id, date)).length;

  function goTo(date: string) {
    setParams({ from: date === today ? null : date });
    scrollArea.current?.scrollTo({ left: 0 });
  }

  function proposal(stay: CalendarStay, room: CalendarRoom, date: string) {
    if (!data) return null;
    const checkedIn = stay.status === "CHECKED_IN";
    const checkInDate = checkedIn ? stay.checkInDate : date;
    const checkOutDate = moveCheckOut(stay, checkInDate);
    const issue = checkedIn && (date < checkInDate || date >= checkOutDate)
      ? "Drop an in-house guest on a day within their current stay."
      : roomMoveIssue(stay, room, checkInDate, checkOutDate, data);
    return { issue, move: { stay, roomId: room.id, checkInDate } };
  }

  function finishDrag() {
    setDragging(null);
    setHovered(null);
  }

  const columns = { gridTemplateColumns: `repeat(${DAYS}, minmax(2.75rem, 1fr))` };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-sm font-medium text-foreground" aria-live="polite">
          {formatCalendarDate(from)} – {formatCalendarDate(to)}
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-36">
            <FormField label="Go to date">
              <DatePicker value={from} onChange={goTo} />
            </FormField>
          </div>
          <Button variant="outline" size="icon" aria-label="Previous week" onClick={() => goTo(addDays(from, -7))}>
            <ChevronLeft />
          </Button>
          <Button variant="outline" onClick={() => goTo(today)}>
            Today
          </Button>
          <Button variant="outline" size="icon" aria-label="Next week" onClick={() => goTo(addDays(from, 7))}>
            <ChevronRight />
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {(["PENDING", "CONFIRMED", "CHECKED_IN", "CHECKED_OUT"] as const).map((s) => (
          <span key={s} className="flex items-center gap-1.5">
            <span className={cn("size-3 rounded-sm border", STAY_TONE[s])} />
            {RESERVATION_STATUS_LABEL[s]}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-sm border border-destructive/40 bg-destructive/15" />
          Maintenance
        </span>
        {canBook && (
          <span className="flex items-center gap-1.5">
            <GripVertical className="size-3.5" />
            Drag a booking or open it to move. Select an empty date to book.
          </span>
        )}
      </div>

      {isLoading || isPlaceholderData ? (
        <Skeleton className="h-96 w-full" />
      ) : isError ? (
        <Card className="p-6">
          <PageError
            description="Couldn't load the calendar."
            action={
              <Button variant="outline" onClick={() => refetch()}>
                Retry
              </Button>
            }
          />
        </Card>
      ) : rooms.length === 0 ? (
        <Card className="p-6">
          <EmptyState title="No rooms yet" description="Add rooms to see their availability here." />
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          <div ref={scrollArea} className="scrollbar-thin overflow-x-auto">
            <div className="min-w-max">
              {/* Day header */}
              <div className="flex border-b border-border">
                <div className="sticky left-0 z-20 w-36 shrink-0 border-r border-border bg-surface px-3 py-2 text-xs font-medium text-muted-foreground">
                  Room
                </div>
                <div className="grid flex-1" style={columns}>
                  {days.map((date) => (
                    <div
                      key={date}
                      aria-current={date === today ? "date" : undefined}
                      title={formatCalendarDate(date)}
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
                  <div className="sticky left-0 z-20 flex w-36 shrink-0 flex-col justify-center border-r border-border bg-surface px-3">
                    <p className="text-sm font-medium leading-tight text-foreground">{room.roomNumber}</p>
                    <p className="truncate text-xs leading-tight text-muted-foreground">
                      {room.roomType.name}
                      {room.status === "OUT_OF_SERVICE" && " · out of service"}
                    </p>
                  </div>
                  <div className="grid flex-1" style={columns}>
                    {days.map((date, i) => {
                      const free = canBook && !holds(room.id, date) && room.status !== "OUT_OF_SERVICE";
                      const active = hovered?.roomId === room.id && hovered.date === date;
                      return (
                        <div
                          key={date}
                          data-room={room.roomNumber}
                          data-date={date}
                          onDragOver={(event) => {
                            if (!dragging) return;
                            event.preventDefault();
                            const valid = proposal(dragging, room, date)?.issue === null;
                            event.dataTransfer.dropEffect = valid ? "move" : "none";
                            setHovered((current) =>
                              current?.roomId === room.id && current.date === date && current.valid === valid
                                ? current
                                : { roomId: room.id, date, valid },
                            );
                          }}
                          onDragLeave={() => setHovered((current) =>
                            current?.roomId === room.id && current.date === date ? null : current,
                          )}
                          onDrop={(event) => {
                            if (!dragging) return;
                            event.preventDefault();
                            const next = proposal(dragging, room, date);
                            finishDrag();
                            if (next?.issue) toast.error(next.issue);
                            else if (next) setMove(next.move);
                          }}
                          style={{ gridColumn: i + 1, gridRow: 1 }}
                          className={cn(
                            "relative min-h-12 border-r border-border",
                            i === DAYS - 1 && "border-r-0",
                            weekday(date) >= 5 && "bg-muted/50",
                            date === today && "bg-accent/5",
                            active && (hovered.valid ? "bg-accent/25" : "bg-destructive/15"),
                          )}
                        >
                          {free && (
                            <button
                              type="button"
                              aria-label={`Book room ${room.roomNumber} on ${formatCalendarDate(date)}`}
                              onClick={() => onBook({ roomId: room.id, checkInDate: date, checkOutDate: addDays(date, 1) })}
                              className={cn(
                                "absolute inset-0 outline-none hover:bg-accent/10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                                dragging && "pointer-events-none",
                              )}
                            />
                          )}
                        </div>
                      );
                    })}
                    {blocks
                      .filter((b) => b.roomId === room.id)
                      .map((b) => (
                        <div
                          key={b.id}
                          title={`Maintenance: ${b.reason} (${formatCalendarDate(b.startDate)} – ${formatCalendarDate(b.endDate)})`}
                          style={{ ...span(b.startDate, b.endDate), gridRow: 1 }}
                          className={cn(
                            "z-10 mx-px flex items-center gap-1 overflow-hidden rounded-md border border-destructive/40 bg-destructive/15 px-1.5 text-xs text-destructive",
                            dragging && "pointer-events-none",
                          )}
                        >
                          <Wrench className="size-3 shrink-0" />
                          <span className="truncate">{b.reason}</span>
                        </div>
                      ))}
                    {stays
                      .filter((s) => s.roomId === room.id)
                      .map((s) => {
                        const movable = canBook && canMoveStay(s);
                        return (
                          <button
                            key={s.id}
                            type="button"
                            draggable={movable}
                            onDragStart={(event) => {
                              if (!movable) return;
                              event.dataTransfer.effectAllowed = "move";
                              event.dataTransfer.setData("text/plain", s.id);
                              setDragging(s);
                            }}
                            onDragEnd={finishDrag}
                            onClick={() => setDetailId(s.id)}
                            title={`${s.guestName} · ${RESERVATION_STATUS_LABEL[s.status]} · ${formatCalendarDate(s.checkInDate)} → ${formatCalendarDate(s.checkOutDate)}`}
                            style={{ ...span(s.checkInDate, s.checkOutDate), gridRow: 1 }}
                            className={cn(
                              "z-10 mx-px flex min-w-0 items-center gap-1 rounded-md border px-1.5 text-left text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                              STAY_TONE[s.status],
                              movable && "cursor-grab",
                              dragging && "pointer-events-none",
                              dragging?.id === s.id && "opacity-40",
                              s.checkInDate < from && "rounded-l-none border-l-0",
                              s.checkOutDate > to && "rounded-r-none border-r-0",
                            )}
                          >
                            {movable && <GripVertical aria-hidden="true" className="size-3 shrink-0" />}
                            <span className="truncate">{s.guestName}</span>
                          </button>
                        );
                      })}
                  </div>
                </div>
              ))}

              {/* Free rooms per night */}
              <div className="flex border-t border-border bg-surface-muted">
                <div className="sticky left-0 z-20 w-36 shrink-0 border-r border-border bg-surface-muted px-3 py-2 text-xs font-medium text-muted-foreground">
                  Free rooms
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
          </div>
        </Card>
      )}

      <ReservationDetailDialog
        open={detailId !== null}
        reservationId={detailId}
        onOpenChange={(open) => !open && setDetailId(null)}
        canManage={canBook}
        onOpenFolio={detailId && canReadBilling(access) ? () => {
          setFolioId(detailId);
          setDetailId(null);
        } : undefined}
        onMove={canBook && detailStay && canMoveStay(detailStay) ? () => {
          setMove({
            stay: detailStay,
            roomId: detailStay.status === "CHECKED_IN" ? "" : detailStay.roomId,
            checkInDate: detailStay.checkInDate,
          });
          setDetailId(null);
        } : undefined}
      />
      <FolioDialog
        reservationId={folioId}
        onOpenChange={(open) => !open && setFolioId(null)}
        canBill={can(access, "billing.manage")}
        canVoid={can(access, "billing.void")}
        canDiscount={can(access, "billing.discount")}
      />
      {data && move && <CalendarMoveDialog data={data} move={move} onClose={() => setMove(null)} />}
    </div>
  );
}
