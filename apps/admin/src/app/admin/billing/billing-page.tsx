"use client";

import { TablePagination, paginationQuery, useTablePagination, type PageMeta } from "@orion/ui/pagination";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CalendarPlus, Receipt, TrendingUp, Users } from "lucide-react";
import { Card } from "@orion/ui/card";
import { Button } from "@orion/ui/button";
import { Skeleton } from "@orion/ui/skeleton";
import { PageError } from "@orion/ui/alert";
import { EmptyState } from "@orion/ui/empty-state";
import { StatCard, StatGrid } from "@orion/ui/stat-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@orion/ui/table";
import { api } from "@orion/shared/api/client";
import { formatMoney } from "@orion/shared/format-currency";
import { formatDateTime } from "@orion/shared/format-date";
import { PAYMENT_METHOD_LABEL, type PaymentMethod } from "@orion/shared/billing";

interface PlatformBilling {
  summary: { collectedThisMonth: string; mrr: string; active: number; trialing: number; pastDue: number };
  payments: {
    id: string;
    organization: { id: string; name: string };
    amount: string;
    method: PaymentMethod;
    reference: string | null;
    months: number;
    periodStart: string;
    periodEnd: string;
    recordedBy: string;
    paidAt: string;
  }[];
}

/** What hotels pay Orion: MRR, this month's takings and every payment. */
export function BillingPage() {
  const table = useTablePagination();
  const { page, pageSize } = table;
  const { data, isLoading, isError, refetch, isPlaceholderData } = useQuery({
    queryKey: ["platform", "billing", page, pageSize],
    queryFn: () => api.get<PlatformBilling & { pagination: PageMeta }>(
      `/api/platform/billing?${paginationQuery(page, pageSize)}`,
    ),
    placeholderData: (previous) => previous,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Billing</h1>
        <p className="text-sm text-muted-foreground">
          Subscription income. Record a hotel&rsquo;s payment from Subscriptions.
        </p>
      </div>
      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : isError || !data ? (
        <Card className="p-6">
          <PageError
            description="Couldn't load billing."
            action={
              <Button variant="outline" onClick={() => refetch()}>
                Retry
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          <StatGrid>
            <StatCard index={0} icon={TrendingUp} tone="accent" label="MRR" value={Number(data.summary.mrr)} format="money" hint="Monthly fees of active hotels" />
            <StatCard index={1} icon={CalendarPlus} tone="success" label="Collected this month" value={Number(data.summary.collectedThisMonth)} format="money" />
            <StatCard index={2} icon={Users} tone="info" label="Active / trial" value={data.summary.active} hint={`${data.summary.trialing} on trial`} />
            <StatCard index={3} icon={AlertTriangle} tone={data.summary.pastDue > 0 ? "destructive" : "success"} label="Past due" value={data.summary.pastDue} />
          </StatGrid>
          {data.payments.length === 0 ? (
            <Card className="p-6">
              <EmptyState icon={<Receipt />} title="No payments yet" description="Payments recorded for hotels show here." />
            </Card>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Received</TableHead>
                    <TableHead>Hotel</TableHead>
                    <TableHead>Period</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.payments.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="whitespace-nowrap text-xs">
                        {formatDateTime(p.paidAt)}
                        <p className="text-muted-foreground">by {p.recordedBy}</p>
                      </TableCell>
                      <TableCell className="font-medium">{p.organization.name}</TableCell>
                      <TableCell className="text-sm">
                        {p.months} month{p.months === 1 ? "" : "s"} · {new Date(p.periodStart).toLocaleDateString()} –{" "}
                        {new Date(p.periodEnd).toLocaleDateString()}
                      </TableCell>
                      <TableCell>
                        {PAYMENT_METHOD_LABEL[p.method]}
                        {p.reference && <p className="text-xs text-muted-foreground">{p.reference}</p>}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">{formatMoney(p.amount)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <TablePagination state={table} meta={data.pagination} busy={isPlaceholderData} />
            </>
          )}
        </>
      )}
    </div>
  );
}
