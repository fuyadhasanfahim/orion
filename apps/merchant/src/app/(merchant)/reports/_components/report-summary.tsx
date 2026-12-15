"use client";

import { useQuery } from "@tanstack/react-query";
import {
  BedDouble,
  CalendarCheck,
  CircleDollarSign,
  FileText,
  Moon,
  Percent,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@orion/ui/card";
import { StatCard, StatGrid, StatGridSkeleton } from "@orion/ui/stat-card";
import { BarChart } from "@orion/ui/bar-chart";
import { Skeleton } from "@orion/ui/skeleton";
import { Button } from "@orion/ui/button";
import { PageError } from "@orion/ui/alert";
import { api } from "@orion/shared/api/client";
import { formatMoney } from "@orion/shared/format-currency";
import { formatCalendarDate } from "@orion/shared/format-date";
import { CHARGE_CATEGORY_LABEL, PAYMENT_METHOD_LABEL, type ChargeCategory, type PaymentMethod } from "@orion/shared/billing";
import type { DateRange, ReportSummary } from "./report-types";

const shortDate = (d: string) => formatCalendarDate(d).replace(/ \d{4}$/, "");
const compactMoney = (n: number) =>
  `৳${Math.abs(n) >= 1000 ? `${(n / 1000).toLocaleString("en-US", { maximumFractionDigits: 1 })}k` : Math.round(n)}`;

export function ReportSummaryView({ range }: { range: DateRange }) {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["reports", "summary", range],
    queryFn: () => api.get<ReportSummary>(`/api/reports/summary?from=${range.from}&to=${range.to}`),
    placeholderData: (previous) => previous,
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <StatGridSkeleton />
        <StatGridSkeleton />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }
  if (isError || !data) {
    return (
      <Card className="p-6">
        <PageError
          description="Couldn't load the report."
          action={
            <Button variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          }
        />
      </Card>
    );
  }

  const k = data.kpis;
  const days = `${data.range.days} day${data.range.days === 1 ? "" : "s"}`;

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground">Rooms</h2>
        <StatGrid>
          <StatCard
            index={0}
            icon={Percent}
            tone="accent"
            label="Occupancy"
            value={k.occupancyPercent}
            format="percent"
            hint={`${k.roomNightsSold} of ${k.availableRoomNights} room-nights`}
          />
          <StatCard
            index={1}
            icon={BedDouble}
            tone="info"
            label="ADR"
            value={Number(k.adr)}
            format="money"
            hint="Average rate per sold night"
          />
          <StatCard
            index={2}
            icon={TrendingUp}
            tone="success"
            label="RevPAR"
            value={Number(k.revpar)}
            format="money"
            hint="Room revenue per available night"
          />
          <StatCard
            index={3}
            icon={Moon}
            label="Avg length of stay"
            value={k.avgLengthOfStay}
            format="decimal"
            hint="Nights per stay"
          />
        </StatGrid>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground">Money & bookings</h2>
        <StatGrid>
          <StatCard
            index={0}
            icon={CircleDollarSign}
            tone="accent"
            label="Room revenue"
            value={Number(k.roomRevenue)}
            format="money"
            hint={`Sold nights over ${days}`}
          />
          <StatCard
            index={1}
            icon={Wallet}
            tone="success"
            label="Collected"
            value={Number(k.collected)}
            format="money"
            hint={Number(k.refunded) > 0 ? `After ${formatMoney(k.refunded)} refunded` : "Payments received"}
          />
          <StatCard
            index={2}
            icon={FileText}
            tone="info"
            label="Invoiced"
            value={Number(k.invoicedTotal)}
            format="money"
            hint={`${k.invoiceCount} invoice${k.invoiceCount === 1 ? "" : "s"} issued`}
          />
          <StatCard
            index={3}
            icon={CalendarCheck}
            label="New bookings"
            value={k.bookings}
            hint={`${k.cancellations} cancelled · ${k.noShows} no-show`}
          />
        </StatGrid>
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Occupancy by day</CardTitle>
            <CardDescription>Share of {k.totalRooms} rooms with a sold night</CardDescription>
          </CardHeader>
          <CardContent>
            <BarChart
              ariaLabel="Occupancy by day"
              data={data.daily.map((d) => ({ key: d.date, label: shortDate(d.date), value: d.occupancyPercent }))}
              format={(v) => `${Math.round(v)}%`}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Collected by day</CardTitle>
            <CardDescription>Payments minus refunds, by business day</CardDescription>
          </CardHeader>
          <CardContent>
            <BarChart
              ariaLabel="Collected by day"
              data={data.daily.map((d) => ({ key: d.date, label: shortDate(d.date), value: Number(d.collected) }))}
              format={compactMoney}
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Breakdown
          title="Payment methods"
          description="Payments received (refunds excluded)"
          empty="No payments in this period."
          rows={data.paymentMethods.map((m) => ({
            key: m.method,
            label: PAYMENT_METHOD_LABEL[m.method as PaymentMethod] ?? m.method,
            amount: m.amount,
            detail: `${m.count} payment${m.count === 1 ? "" : "s"}`,
          }))}
        />
        <Breakdown
          title="Room types"
          description="Room revenue from sold nights"
          empty="No sold nights in this period."
          rows={data.byRoomType.map((t) => ({
            key: t.name,
            label: t.name,
            amount: t.revenue,
            detail: `${t.nights} night${t.nights === 1 ? "" : "s"}`,
          }))}
        />
        <Breakdown
          title="Extra charges"
          description="Folio charges by category"
          empty="No extra charges in this period."
          rows={data.chargeCategories.map((c) => ({
            key: c.category,
            label: CHARGE_CATEGORY_LABEL[c.category as ChargeCategory] ?? c.category,
            amount: c.amount,
            detail: `${c.count} charge${c.count === 1 ? "" : "s"}`,
          }))}
        />
      </div>
    </div>
  );
}

/** Ranked list with a share bar — one hue (magnitude), labels in text ink. */
function Breakdown({
  title,
  description,
  empty,
  rows,
}: {
  title: string;
  description: string;
  empty: string;
  rows: { key: string; label: string; amount: string; detail: string }[];
}) {
  const total = rows.reduce((n, r) => n + Number(r.amount), 0);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{empty}</p>
        ) : (
          <ul className="space-y-3">
            {rows.map((r) => {
              const share = total === 0 ? 0 : (Number(r.amount) / total) * 100;
              return (
                <li key={r.key} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium text-foreground">{r.label}</span>
                    <span className="tabular-nums text-foreground">{formatMoney(r.amount)}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-accent/80" style={{ width: `${share}%` }} />
                  </div>
                  <p className="flex justify-between text-xs text-muted-foreground">
                    <span>{r.detail}</span>
                    <span className="tabular-nums">{share.toFixed(0)}%</span>
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
