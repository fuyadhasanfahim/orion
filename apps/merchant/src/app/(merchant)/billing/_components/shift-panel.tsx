"use client";

import { TablePagination, paginationQuery, useTablePagination, type PageMeta } from "@orion/ui/pagination";
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Lock } from "lucide-react";
import { Button } from "@orion/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@orion/ui/card";
import { Input } from "@orion/ui/input";
import { FormField } from "@orion/ui/form-field";
import { Skeleton } from "@orion/ui/skeleton";
import { PageError } from "@orion/ui/alert";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@orion/ui/table";
import { toast } from "@orion/ui/toast";
import { api, ApiError } from "@orion/shared/api/client";
import { cn } from "@orion/shared/utils";
import { formatMoney } from "@orion/shared/format-currency";
import { formatDateTime } from "@orion/shared/format-date";
import { PAYMENT_METHOD_LABEL, type PaymentMethod } from "@orion/shared/billing";

interface ShiftSummary {
  openedAt: string;
  totals: Record<string, string>;
  paymentCount: number;
  expectedCash: string;
  checklist: {
    arrivalsNotCheckedIn: number;
    guestsDueOut: number;
    departedWithBalance: { count: number; amount: string };
    urgentTasks: number;
  };
}

interface ShiftClose {
  id: string;
  openedAt: string;
  closedAt: string;
  closedBy: string;
  totals: Record<string, string>;
  paymentCount: number;
  expectedCash: string;
  countedCash: string;
  difference: string;
  /** Off by more than the hotel's cash-variance threshold — the owner was alerted. */
  flagged: boolean;
  note: string | null;
}

const SHIFT_QUERY_KEY = ["billing", "shift"] as const;
const MONEY = /^\d{1,10}(\.\d{1,2})?$/;

const methodTotals = (totals: Record<string, string>) =>
  Object.entries(totals)
    .map(([m, a]) => `${PAYMENT_METHOD_LABEL[m as PaymentMethod] ?? m} ${formatMoney(a)}`)
    .join(" · ") || "—";

/** End-of-day: what was taken since the last close, a quick night audit, and the cash count. */
export function ShiftPanel({ canClose }: { canClose: boolean }) {
  const queryClient = useQueryClient();
  const current = useQuery({
    queryKey: [...SHIFT_QUERY_KEY, "current"],
    queryFn: () => api.get<ShiftSummary>("/api/shifts/current"),
  });
  const pagination = useTablePagination("shift");
  const { page, pageSize } = pagination;
  const history = useQuery({
    queryKey: [...SHIFT_QUERY_KEY, "history", { page, pageSize }],
    queryFn: () => api.get<{ closes: ShiftClose[]; pagination: PageMeta }>(`/api/shifts?${paginationQuery(page, pageSize)}`),
    placeholderData: (previous) => previous,
  });
  const [counted, setCounted] = React.useState("");
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const shift = current.data;
  const difference = shift && MONEY.test(counted) ? Number(counted) - Number(shift.expectedCash) : null;

  async function close() {
    if (!MONEY.test(counted)) {
      toast.error("Enter the cash you counted, e.g. 12500.");
      return;
    }
    setBusy(true);
    try {
      const result = await api.post<ShiftClose>("/api/shifts/close", { countedCash: counted, note: note || undefined });
      const diff = Number(result.difference);
      toast.success(
        diff === 0 ? "Shift closed — cash balanced." : `Shift closed — ${diff < 0 ? "short" : "over"} ${formatMoney(String(Math.abs(diff)))}.`,
      );
      setCounted("");
      setNote("");
      await queryClient.invalidateQueries({ queryKey: SHIFT_QUERY_KEY });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't close the shift.");
    } finally {
      setBusy(false);
    }
  }

  if (current.isLoading) return <Skeleton className="h-64 w-full" />;
  if (current.isError || !shift) {
    return (
      <Card className="p-6">
        <PageError
          description="Couldn't load the current shift."
          action={
            <Button variant="outline" onClick={() => current.refetch()}>
              Retry
            </Button>
          }
        />
      </Card>
    );
  }

  const checks = [
    { n: shift.checklist.arrivalsNotCheckedIn, ok: "All of today's arrivals are in", bad: "arrival(s) today not checked in — check in or mark no-show" },
    { n: shift.checklist.guestsDueOut, ok: "Nobody overdue to check out", bad: "guest(s) due out still checked in" },
    {
      n: shift.checklist.departedWithBalance.count,
      ok: "Departed guests are paid up",
      bad: `departed guest(s) still owe ${formatMoney(shift.checklist.departedWithBalance.amount)}`,
    },
    { n: shift.checklist.urgentTasks, ok: "No urgent maintenance open", bad: "urgent maintenance task(s) open" },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Current shift</CardTitle>
            <CardDescription>
              Since {formatDateTime(shift.openedAt)} · {shift.paymentCount} payment{shift.paymentCount === 1 ? "" : "s"}.
              Refunds are subtracted; company-account transfers aren&rsquo;t money taken.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {Object.keys(shift.totals).length === 0 ? (
              <p className="text-muted-foreground">Nothing taken yet.</p>
            ) : (
              Object.entries(shift.totals).map(([method, amount]) => (
                <div key={method} className="flex justify-between">
                  <span className="text-muted-foreground">{PAYMENT_METHOD_LABEL[method as PaymentMethod] ?? method}</span>
                  <span className="tabular-nums">{formatMoney(amount)}</span>
                </div>
              ))
            )}
            <div className="flex justify-between border-t border-border pt-2 text-base font-semibold">
              <span>Cash expected in the drawer</span>
              <span className="tabular-nums">{formatMoney(shift.expectedCash)}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Night audit</CardTitle>
            <CardDescription>Worth sorting out before you close the day.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {checks.map((c) => (
                <li key={c.ok} className="flex items-start gap-2">
                  {c.n === 0 ? (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
                  ) : (
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
                  )}
                  <span className={c.n === 0 ? "text-muted-foreground" : "text-foreground"}>
                    {c.n === 0 ? c.ok : `${c.n} ${c.bad}`}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      {canClose && (
        <Card>
          <CardHeader>
            <CardTitle>Close the shift</CardTitle>
            <CardDescription>Count the cash in the drawer. The next shift starts from now.</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-[12rem_1fr_auto] sm:items-end">
            <FormField label="Cash counted (৳)" required>
              <Input inputMode="decimal" value={counted} onChange={(e) => setCounted(e.target.value)} />
            </FormField>
            <FormField label="Note" optional>
              <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Explain any difference" />
            </FormField>
            <Button icon={<Lock />} loading={busy} loadingText="Closing…" onClick={close}>
              Close shift
            </Button>
            {difference !== null && (
              <p
                className={cn(
                  "text-sm sm:col-span-3",
                  difference === 0 ? "text-success" : difference < 0 ? "text-destructive" : "text-warning",
                )}
              >
                {difference === 0
                  ? "Balanced."
                  : `${difference < 0 ? "Short" : "Over"} by ${formatMoney(Math.abs(difference).toFixed(2))}.`}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-foreground">Past closes</h3>
        {history.isLoading ? (
          <Skeleton className="h-24 w-full" />
        ) : (history.data?.closes ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">No shift has been closed yet.</p>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Closed</TableHead>
                  <TableHead>By</TableHead>
                  <TableHead>Taken</TableHead>
                  <TableHead className="text-right">Expected cash</TableHead>
                  <TableHead className="text-right">Counted</TableHead>
                  <TableHead className="text-right">Difference</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.data!.closes.map((c) => {
                  const diff = Number(c.difference);
                  return (
                    <TableRow key={c.id} className={cn(c.flagged && "bg-destructive/5")}>
                      <TableCell className="whitespace-nowrap text-xs">{formatDateTime(c.closedAt)}</TableCell>
                      <TableCell>{c.closedBy}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {methodTotals(c.totals)}
                        {c.note && <p className="text-foreground">{c.note}</p>}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatMoney(c.expectedCash)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatMoney(c.countedCash)}</TableCell>
                      <TableCell
                        className={cn(
                          "text-right font-medium tabular-nums",
                          diff === 0 ? "text-success" : diff < 0 ? "text-destructive" : "text-warning",
                        )}
                      >
                        <span className="inline-flex items-center gap-1">
                          {c.flagged && <AlertTriangle className="size-3.5" aria-label="Above the alert threshold" />}
                          {diff === 0 ? "Balanced" : `${diff < 0 ? "−" : "+"}${formatMoney(Math.abs(diff).toFixed(2))}`}
                        </span>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <TablePagination state={pagination} meta={history.data?.pagination} busy={history.isPlaceholderData} />
          </>
        )}
      </div>
    </div>
  );
}
