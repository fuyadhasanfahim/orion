"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Printer } from "lucide-react";
import { Card } from "@orion/ui/card";
import { Button } from "@orion/ui/button";
import { Skeleton } from "@orion/ui/skeleton";
import { Alert, PageError } from "@orion/ui/alert";
import { api, ApiError } from "@orion/shared/api/client";
import { formatMoney } from "@orion/shared/format-currency";
import { formatCalendarDate, formatDateTime } from "@orion/shared/format-date";
import { PAYMENT_METHOD_LABEL, receiptQueryKey, type PaymentReceipt } from "@orion/shared/billing";

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1.5 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right text-foreground">{value}</span>
    </div>
  );
}

/**
 * A printable payment / refund receipt. Same print approach as the invoice:
 * app chrome and this toolbar are hidden via `print:hidden`.
 */
export function ReceiptView({ paymentId }: { paymentId: string }) {
  const { data: r, isLoading, isError, error, refetch } = useQuery({
    queryKey: receiptQueryKey(paymentId),
    queryFn: () => api.get<PaymentReceipt>(`/api/billing/payments/${paymentId}/receipt`),
  });

  const toolbar = (
    <div className="flex items-center justify-between gap-3 print:hidden">
      <Button variant="ghost" icon={<ArrowLeft />} onClick={() => history.back()}>
        Back
      </Button>
      {r && (
        <Button icon={<Printer />} onClick={() => window.print()}>
          Print / Save PDF
        </Button>
      )}
    </div>
  );

  if (isLoading) {
    return (
      <div className="mx-auto max-w-md space-y-4">
        {toolbar}
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }
  if (isError || !r) {
    return (
      <div className="mx-auto max-w-md space-y-4">
        {toolbar}
        <Card className="p-6">
          <PageError
            description={error instanceof ApiError ? error.message : "Couldn't load this receipt."}
            action={
              <Button variant="outline" onClick={() => refetch()}>
                Retry
              </Button>
            }
          />
        </Card>
      </div>
    );
  }

  const refund = r.type === "REFUND";
  const balance = Number(r.folioBalance);

  return (
    <div className="mx-auto max-w-md space-y-4">
      {toolbar}
      {r.voided && (
        <Alert variant="destructive" title="This payment was voided">
          Voided by {r.voided.by} on {formatDateTime(r.voided.at)} — {r.voided.reason}.
        </Alert>
      )}
      <Card className="space-y-5 p-6 print:border-0 print:p-0 print:shadow-none">
        <header className="space-y-0.5 text-center">
          <h1 className="text-lg font-semibold text-foreground">{r.hotel.name}</h1>
          <p className="text-xs text-muted-foreground">
            {r.hotel.address}, {r.hotel.city}
          </p>
          {(r.hotel.phone || r.hotel.email) && (
            <p className="text-xs text-muted-foreground">{[r.hotel.phone, r.hotel.email].filter(Boolean).join(" · ")}</p>
          )}
          {r.hotel.vatRegistrationNo && <p className="text-xs text-muted-foreground">BIN: {r.hotel.vatRegistrationNo}</p>}
        </header>

        <div className="border-y border-dashed border-border py-3 text-center">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {refund ? "Refund receipt" : "Payment receipt"}
          </p>
          <p className="text-base font-semibold tabular-nums text-foreground">{r.receiptNumber}</p>
          <p className={`mt-2 text-3xl font-semibold tabular-nums ${r.voided ? "text-muted-foreground line-through" : "text-foreground"}`}>
            {refund ? "−" : ""}
            {formatMoney(r.amount)}
          </p>
        </div>

        <div className="divide-y divide-border/60">
          <Row label="Date" value={formatDateTime(r.receivedAt)} />
          <Row label={refund ? "Refunded to" : "Received from"} value={r.guest.name} />
          <Row label="Phone" value={r.guest.phone} />
          <Row label="Method" value={PAYMENT_METHOD_LABEL[r.method]} />
          {r.reference && <Row label="Reference" value={r.reference} />}
          <Row
            label="Stay"
            value={`Room ${r.stay.roomNumber} · ${formatCalendarDate(r.stay.checkInDate)} → ${formatCalendarDate(r.stay.checkOutDate)}`}
          />
          {r.note && <Row label="Note" value={r.note} />}
        </div>

        <div className="space-y-0.5 rounded-lg bg-muted/40 p-3">
          <Row label="Folio total" value={formatMoney(r.folioTotal)} />
          <Row
            label={balance < 0 ? "Owed to guest (now)" : "Balance due (now)"}
            value={<span className="font-semibold">{formatMoney(String(Math.abs(balance)))}</span>}
          />
        </div>

        <footer className="text-center text-xs text-muted-foreground">
          {refund ? "Refunded" : "Received"} by {r.receivedBy}. Thank you.
        </footer>
      </Card>
    </div>
  );
}
