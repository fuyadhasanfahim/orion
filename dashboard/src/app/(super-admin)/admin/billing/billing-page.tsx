"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CalendarPlus, Receipt, TrendingUp, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageError } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api";
import { formatMoney } from "@/lib/format-currency";
import { formatDateTime } from "@/lib/format-date";
import { PAYMENT_METHOD_LABEL, type PaymentMethod } from "@/lib/billing";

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
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["platform", "billing"],
    queryFn: () => api.get<PlatformBilling>("/api/platform/billing"),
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
          )}
        </>
      )}
    </div>
  );
}
