"use client";

import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Printer } from "lucide-react";
import { Card } from "@orion/ui/card";
import { Button } from "@orion/ui/button";
import { Skeleton } from "@orion/ui/skeleton";
import { Alert, PageError } from "@orion/ui/alert";
import { api, ApiError } from "@orion/shared/api/client";
import { formatMoney, formatSignedMoney } from "@orion/shared/format-currency";
import { formatCalendarDate, formatDateTime } from "@orion/shared/format-date";
import { PAYMENT_METHOD_LABEL, receiptQueryKey, type PaymentReceipt } from "@orion/shared/billing";
import { ExportFooter } from "../../_components/export-footer";
import type { ExportBranding } from "@/lib/export-branding";

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1.5 text-sm">
      <span className="min-w-0 wrap-anywhere text-muted-foreground">{label}</span>
      <span className="min-w-0 shrink-0 max-w-[65%] wrap-anywhere text-right text-foreground">{value}</span>
    </div>
  );
}

/**
 * A printable payment / refund receipt. Same print approach as the invoice:
 * app chrome and this toolbar are hidden via `print:hidden`.
 */
export function ReceiptView({ paymentId, branding }: { paymentId: string; branding: ExportBranding }) {
  const { data: r, isLoading, isError, error, refetch } = useQuery({
    queryKey: receiptQueryKey(paymentId),
    queryFn: () => api.get<PaymentReceipt>(`/api/billing/payments/${paymentId}/receipt`),
  });

  const refund = r?.type === "REFUND";
  const onAccount = r?.method === "CITY_LEDGER";
  const receiptType = refund ? "Refund Receipt" : onAccount ? "Company Account Receipt" : "Payment Receipt";
  const printTitle = r?.receiptNumber;

  useEffect(() => {
    if (!printTitle) return;
    // The browser uses the document title for the suggested PDF filename.
    const previousTitle = document.title;
    document.title = printTitle;
    return () => {
      if (document.title === printTitle) document.title = previousTitle;
    };
  }, [printTitle]);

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

  const balance = Number(r.folioBalance);
  const breakdown = r.breakdown;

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
            {[r.hotel.address, r.hotel.city].filter(Boolean).join(", ")}
          </p>
          {(r.hotel.phone || r.hotel.email) && (
            <p className="text-xs text-muted-foreground">{[r.hotel.phone, r.hotel.email].filter(Boolean).join(" · ")}</p>
          )}
          {r.hotel.vatRegistrationNo && <p className="text-xs text-muted-foreground">BIN: {r.hotel.vatRegistrationNo}</p>}
        </header>

        <div className="border-y border-dashed border-border py-3 text-center">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {receiptType}
          </p>
          <p className="text-base font-semibold tabular-nums text-foreground">{r.receiptNumber}</p>
          <p className={`mt-2 text-3xl font-semibold tabular-nums ${r.voided ? "text-muted-foreground line-through" : "text-foreground"}`}>
            {refund ? "−" : ""}
            {formatMoney(r.amount)}
          </p>
        </div>

        <div className="divide-y divide-border/60">
          <Row label="Date" value={formatDateTime(r.receivedAt)} />
          <Row label={refund ? "Refunded to" : onAccount ? "Guest" : "Received from"} value={r.guest.name} />
          <Row label="Phone" value={r.guest.phone} />
          <Row label="Method" value={PAYMENT_METHOD_LABEL[r.method]} />
          {r.companyName && <Row label="Company" value={r.companyName} />}
          {r.reference && <Row label="Reference" value={r.reference} />}
          <Row
            label="Stay"
            value={`Room ${r.stay.roomNumber} · ${formatCalendarDate(r.stay.checkInDate)} → ${formatCalendarDate(r.stay.checkOutDate)}`}
          />
          {r.note && <Row label="Note" value={r.note} />}
        </div>

        <div className="space-y-0.5 rounded-lg bg-muted/40 p-3">
          {breakdown && (
            <section aria-label="Current stay charges" className="border-b border-border/60 pb-1">
              {breakdown.roomCharges.map((line, index) => (
                <Row
                  key={index}
                  label={line.description}
                  value={formatMoney(line.amount)}
                />
              ))}
              {breakdown.extraCharges.map((line) => (
                <Row
                  key={line.id}
                  label={line.quantity > 1 ? `${line.description} × ${line.quantity}` : line.description}
                  value={formatMoney(line.amount)}
                />
              ))}
              {breakdown.discounts.map((line) => (
                <Row key={line.id} label={line.description} value={formatSignedMoney(line.amount)} />
              ))}
              {Number(breakdown.totals.serviceCharge) !== 0 && (
                <Row label="Service charge" value={formatMoney(breakdown.totals.serviceCharge)} />
              )}
              {Number(breakdown.totals.vatAmount) !== 0 && (
                <Row label="VAT" value={formatMoney(breakdown.totals.vatAmount)} />
              )}
            </section>
          )}
          <Row label="Folio total" value={formatMoney(r.folioTotal)} />
          <Row
            label={balance < 0 ? "Owed to guest (now)" : "Balance due (now)"}
            value={<span className="font-semibold">{formatMoney(String(Math.abs(balance)))}</span>}
          />
        </div>

        <p className="text-center text-xs text-muted-foreground">
          {refund ? "Refunded" : onAccount ? "Posted" : "Received"} by {r.receivedBy}. Thank you.
        </p>
        <ExportFooter {...branding} />
      </Card>
    </div>
  );
}
