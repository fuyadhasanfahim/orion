"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import { AlertTriangle, ArrowRight, BarChart3, CalendarCheck, History, LogIn, LogOut, Wallet } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { BarChart } from "@/components/ui/bar-chart";
import { AnimatedNumber } from "@/components/ui/stat-card";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { formatCalendarDate, todayBusinessDate } from "@/lib/format-date";
import { MARKET_TIMEZONE } from "@/lib/onboarding-data/data";
import { can } from "@/lib/tenant/access";
import type { TenantContext } from "@/lib/tenant/context";
import { ROOM_STATUS_LABEL, ROOM_STATUS_VARIANT } from "@/app/(tenant)/rooms/_components/room-status";
import { HOUSEKEEPING_QUERY_KEY } from "@/app/(tenant)/housekeeping/_components/housekeeping-query";
import type { HousekeepingRoomItem, RoomStatus } from "@/app/(tenant)/housekeeping/_components/types";
import type { ActivityPage, ReportSummary } from "@/app/(tenant)/reports/_components/report-types";
import { FrontDeskStatCards, STATS_QUERY_KEY } from "./page-stats";
import { useT } from "@/lib/i18n/provider";
import { msg } from "@/lib/i18n/translate";

interface TodayStay {
  reservationId: string;
  guestName: string;
  guestPhone: string;
  roomNumber: string;
  roomType: string;
  roomStatus: RoomStatus;
  status: string;
  checkInDate: string;
  checkOutDate: string;
  overdue: boolean;
  missingId: boolean;
}

interface BillingStats {
  openFolios: number;
  outstanding: string;
  collectedThisMonth: string;
  invoicesThisMonth: number;
}

const READY: ReadonlySet<RoomStatus> = new Set(["CLEAN", "INSPECTED"]);

// Room tiles: housekeeping state as the fill, occupancy as a dot.
const TILE: Record<RoomStatus, string> = {
  CLEAN: "border-success/30 bg-success/10 text-success",
  INSPECTED: "border-success/30 bg-success/10 text-success",
  DIRTY: "border-warning/40 bg-warning/10 text-warning",
  CLEANING: "border-info/40 bg-info/10 text-info",
  OUT_OF_SERVICE: "border-destructive/40 bg-destructive/10 text-destructive",
};

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function greeting() {
  const hour = Number(formatInTimeZone(new Date(), MARKET_TIMEZONE, "H"));
  return hour < 12 ? msg("Good morning") : hour < 17 ? msg("Good afternoon") : msg("Good evening");
}

export function OverviewDashboard({
  firstName,
  hotelName,
  access,
}: {
  firstName?: string;
  hotelName: string;
  access: TenantContext["access"];
}) {
  const t = useT();
  const today = todayBusinessDate();
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">
            {formatInTimeZone(new Date(), MARKET_TIMEZONE, "EEEE, d MMMM yyyy")}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {t(greeting())}
            {firstName ? `, ${firstName}` : ""}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t("Here’s what’s happening at {hotel} today.", { hotel: hotelName })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href="/reservations">
              <CalendarCheck /> {t("Reservations")}
            </Link>
          </Button>
          {can(access, "billing.view") && (
            <Button asChild variant="outline">
              <Link href="/billing">
                <Wallet /> {t("Billing")}
              </Link>
            </Button>
          )}
          {can(access, "reports.view") && (
            <Button asChild>
              <Link href="/reports">
                <BarChart3 /> {t("Reports")}
              </Link>
            </Button>
          )}
        </div>
      </div>

      <FrontDeskStatCards />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:col-span-2">
          <TodayList kind="arrivals" today={today} />
          <TodayList kind="departures" today={today} />
        </div>
        <OccupancyCard />
      </div>

      <RoomBoard />

      {(can(access, "billing.view") || can(access, "reports.view")) && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          {can(access, "billing.view") && <MoneyCard showTrend={can(access, "reports.view")} />}
          {can(access, "reports.view") && <RecentActivity />}
        </div>
      )}
    </div>
  );
}

// ─── Arrivals / departures ──────────────────────────────────────────────────

function useToday() {
  return useQuery({
    queryKey: [...STATS_QUERY_KEY, "today"],
    queryFn: () => api.get<{ arrivals: TodayStay[]; departures: TodayStay[] }>("/api/stats/today"),
  });
}

function TodayList({ kind, today }: { kind: "arrivals" | "departures"; today: string }) {
  const t = useT();
  const { data, isLoading } = useToday();
  const rows = data?.[kind] ?? [];
  const arrivals = kind === "arrivals";
  const Icon = arrivals ? LogIn : LogOut;

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Icon className={cn("size-4", arrivals ? "text-accent" : "text-info")} />
            {arrivals ? t("Arriving today") : t("Departing today")}
          </CardTitle>
          <CardDescription>
            {arrivals ? t("Not checked in yet") : t("Still checked in, due out today or overdue")}
          </CardDescription>
        </div>
        {!isLoading && (
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold tabular-nums text-foreground">
            {rows.length}
          </span>
        )}
      </CardHeader>
      <CardContent className="flex-1">
        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        ) : rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {arrivals ? t("No more arrivals today.") : t("Nobody is due out.")}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {rows.slice(0, 6).map((stay) => {
              const ready = READY.has(stay.roomStatus);
              return (
                <li key={stay.reservationId} className="flex items-center gap-3 py-2.5">
                  <Avatar fallback={initials(stay.guestName)} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate text-sm font-medium text-foreground">
                      {stay.guestName}
                      {arrivals && stay.missingId && (
                        <span
                          title={t("No ID on the guest profile — collect NID or passport at check-in")}
                          className="rounded bg-warning/15 px-1 text-[10px] font-semibold text-warning"
                        >
                          {t("No ID")}
                        </span>
                      )}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {t("Room {number}", { number: stay.roomNumber })} · {stay.roomType}
                      {!arrivals && ` · ${t("since {date}", { date: formatCalendarDate(stay.checkInDate) })}`}
                    </p>
                  </div>
                  {arrivals ? (
                    <Badge variant={ready ? "success" : ROOM_STATUS_VARIANT[stay.roomStatus]}>
                      {ready ? t("Room ready") : t(ROOM_STATUS_LABEL[stay.roomStatus])}
                    </Badge>
                  ) : stay.overdue ? (
                    <Badge variant="destructive">
                      <AlertTriangle /> {t("Overdue")}
                    </Badge>
                  ) : (
                    <Badge variant="info">
                      {stay.checkOutDate === today ? t("Today") : formatCalendarDate(stay.checkOutDate)}
                    </Badge>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {rows.length > 6 && <p className="pt-2 text-xs text-muted-foreground">{t("+{count} more", { count: rows.length - 6 })}</p>}
      </CardContent>
      <div className="border-t border-border px-6 py-3">
        <Link href="/reservations" className="flex items-center gap-1 text-sm font-medium text-accent hover:underline">
          {t("Open reservations")} <ArrowRight className="size-3.5" />
        </Link>
      </div>
    </Card>
  );
}

// ─── Occupancy ring ─────────────────────────────────────────────────────────

function useRooms() {
  return useQuery({
    queryKey: HOUSEKEEPING_QUERY_KEY,
    queryFn: () => api.get<{ rooms: HousekeepingRoomItem[] }>("/api/housekeeping/rooms?status=ALL"),
  });
}

function OccupancyCard() {
  const t = useT();
  const { data, isLoading } = useRooms();
  const rooms = data?.rooms ?? [];
  const total = rooms.length;
  const occupied = rooms.filter((r) => r.occupancy.occupied).length;
  const pct = total === 0 ? 0 : Math.round((occupied / total) * 100);
  const count = (pred: (r: HousekeepingRoomItem) => boolean) => rooms.filter(pred).length;
  const vacantReady = count((r) => !r.occupancy.occupied && READY.has(r.room.status));
  const needsCleaning = count((r) => r.room.status === "DIRTY" || r.room.status === "CLEANING");
  const outOfService = count((r) => r.room.status === "OUT_OF_SERVICE");

  const radius = 52;
  const circumference = 2 * Math.PI * radius;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>{t("Occupancy now")}</CardTitle>
        <CardDescription>{t("Rooms with a checked-in guest")}</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="mx-auto size-36 rounded-full" />
        ) : (
          <div className="flex flex-col items-center gap-4">
            <div className="relative size-36">
              <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
                <circle cx="60" cy="60" r={radius} className="fill-none stroke-muted" strokeWidth="10" />
                <circle
                  cx="60"
                  cy="60"
                  r={radius}
                  className="fill-none stroke-accent transition-[stroke-dashoffset] duration-700 ease-out"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={circumference * (1 - pct / 100)}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-3xl font-semibold tracking-tight text-foreground">
                  <AnimatedNumber value={pct} format="percent" />
                </span>
                <span className="text-xs text-muted-foreground">
                  {t("{occupied} of {total} rooms", { occupied, total })}
                </span>
              </div>
            </div>
            <dl className="grid w-full grid-cols-3 gap-2 text-center">
              {[
                [msg("Vacant & ready"), vacantReady, "text-success"],
                [msg("Needs cleaning"), needsCleaning, "text-warning"],
                [msg("Out of service"), outOfService, "text-destructive"],
              ].map(([label, value, tone]) => (
                <div key={label as string} className="rounded-lg bg-muted/40 px-2 py-2">
                  <dd className={cn("text-lg font-semibold tabular-nums", tone as string)}>{value as number}</dd>
                  <dt className="text-[11px] leading-tight text-muted-foreground">{t(label as string)}</dt>
                </div>
              ))}
            </dl>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Room board ─────────────────────────────────────────────────────────────

function RoomBoard() {
  const t = useT();
  const { data, isLoading } = useRooms();
  const rooms = data?.rooms ?? [];
  const floors = [...new Set(rooms.map((r) => r.room.floor))].sort((a, b) => a - b);

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-3">
        <div>
          <CardTitle>{t("Room board")}</CardTitle>
          <CardDescription>
            {t("Every room at a glance — colour is housekeeping status, a dot means occupied.")}
          </CardDescription>
        </div>
        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
          {(["CLEAN", "DIRTY", "CLEANING", "OUT_OF_SERVICE"] as RoomStatus[]).map((s) => (
            <span key={s} className="flex items-center gap-1.5">
              <span className={cn("size-2.5 rounded-sm border", TILE[s])} />
              {s === "CLEAN" ? t("Clean / inspected") : t(ROOM_STATUS_LABEL[s])}
            </span>
          ))}
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-foreground" /> {t("Occupied")}
          </span>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-24 w-full" />
        ) : rooms.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{t("No rooms yet — add them under Rooms.")}</p>
        ) : (
          <div className="space-y-3">
            {floors.map((floor) => (
              <div key={floor} className="flex gap-3">
                <span className="w-14 shrink-0 pt-2 text-xs font-medium text-muted-foreground">{t("Floor {floor}", { floor })}</span>
                <div className="flex flex-wrap gap-2">
                  {rooms
                    .filter((r) => r.room.floor === floor)
                    .map(({ room, occupancy }) => (
                      <Link
                        key={room.id}
                        href="/housekeeping"
                        title={`Room ${room.roomNumber} · ${room.roomType.name} · ${t(ROOM_STATUS_LABEL[room.status])}${occupancy.occupied ? ` · ${t("Occupied")}` : ""}`}
                        className={cn(
                          "relative flex h-11 w-16 items-center justify-center rounded-lg border text-sm font-semibold tabular-nums outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-ring",
                          TILE[room.status],
                        )}
                      >
                        {room.roomNumber}
                        {occupancy.occupied && (
                          <span
                            className="absolute top-1 right-1 size-2 rounded-full bg-foreground"
                            aria-label={t("Occupied")}
                          />
                        )}
                      </Link>
                    ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Money ──────────────────────────────────────────────────────────────────

function shift(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function MoneyCard({ showTrend }: { showTrend: boolean }) {
  const t = useT();
  const today = todayBusinessDate();
  const { data: stats, isLoading } = useQuery({
    queryKey: [...STATS_QUERY_KEY, "billing"],
    queryFn: () => api.get<BillingStats>("/api/stats/billing"),
  });
  const { data: report } = useQuery({
    queryKey: ["reports", "summary", { from: shift(today, -13), to: today }],
    queryFn: () => api.get<ReportSummary>(`/api/reports/summary?from=${shift(today, -13)}&to=${today}`),
    enabled: showTrend,
  });
  const outstanding = Number(stats?.outstanding ?? 0);

  return (
    <Card className={cn(!showTrend && "xl:col-span-3", showTrend && "xl:col-span-2")}>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2">
          <Wallet className="size-4 text-success" /> {t("Money")}
        </CardTitle>
        <CardDescription>{t("This month, and what’s still owed")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading || !stats ? (
          <Skeleton className="h-16 w-full" />
        ) : (
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-lg bg-muted/40 p-3">
              <p className="text-xs text-muted-foreground">{t("Collected this month")}</p>
              <p className="text-lg font-semibold text-foreground">
                <AnimatedNumber value={Number(stats.collectedThisMonth)} format="money" />
              </p>
            </div>
            <div className="rounded-lg bg-muted/40 p-3">
              <p className="text-xs text-muted-foreground">{t("Outstanding")}</p>
              <p className={cn("text-lg font-semibold", outstanding > 0 ? "text-destructive" : "text-foreground")}>
                <AnimatedNumber value={outstanding} format="money" />
              </p>
            </div>
            <div className="rounded-lg bg-muted/40 p-3">
              <p className="text-xs text-muted-foreground">{t("Open folios")}</p>
              <p className="text-lg font-semibold text-foreground">
                <AnimatedNumber value={stats.openFolios} />
              </p>
            </div>
          </div>
        )}
        {showTrend && report && (
          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">{t("Collected, last 14 days")}</p>
            <BarChart
              height={110}
              ariaLabel={t("Collected, last 14 days")}
              data={report.daily.map((d) => ({
                key: d.date,
                label: formatCalendarDate(d.date).replace(/ \d{4}$/, ""),
                value: Number(d.collected),
              }))}
              format={(v) => (Math.abs(v) >= 1000 ? `৳${(v / 1000).toFixed(1)}k` : `৳${Math.round(v)}`)}
            />
          </div>
        )}
        <Link href="/billing" className="flex items-center gap-1 text-sm font-medium text-accent hover:underline">
          {t("Open billing")} <ArrowRight className="size-3.5" />
        </Link>
      </CardContent>
    </Card>
  );
}

// ─── Recent activity ────────────────────────────────────────────────────────

function RecentActivity() {
  const t = useT();
  const { data, isLoading } = useQuery({
    queryKey: ["reports", "activity", { recent: true }],
    queryFn: () => api.get<ActivityPage>("/api/reports/activity?page=1&pageSize=6"),
  });
  const items = data?.data ?? [];

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2">
          <History className="size-4 text-accent" /> {t("Recent activity")}
        </CardTitle>
        <CardDescription>{t("Latest actions by your team")}</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        ) : items.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{t("Nothing yet today.")}</p>
        ) : (
          <ul className="space-y-3">
            {items.map((item) => (
              <li key={item.id} className="flex gap-2.5">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm leading-snug text-foreground">{item.summary}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.actorName} · {formatDistanceToNow(new Date(item.createdAt), { addSuffix: true })}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
        <Link href="/reports" className="mt-4 flex items-center gap-1 text-sm font-medium text-accent hover:underline">
          Full activity log <ArrowRight className="size-3.5" />
        </Link>
      </CardContent>
    </Card>
  );
}
