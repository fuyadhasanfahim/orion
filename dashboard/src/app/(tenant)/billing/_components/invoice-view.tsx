"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Printer } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageError } from "@/components/ui/alert";
import { api, ApiError } from "@/lib/api";
import { formatMoney } from "@/lib/format-currency";
import { formatCalendarDate, formatDateTime } from "@/lib/format-date";
import { PAYMENT_METHOD_LABEL, invoiceQueryKey, type InvoiceDetail } from "@/lib/billing";

/**
 * The printable invoice. "Print / Save PDF" uses the browser's print dialog;
 * the app chrome (sidebar, header, this toolbar) is hidden in print via
 * `print:hidden`, so the page prints as a clean A4 bill.
 */
export function InvoiceView({ invoiceId }: { invoiceId: string }) {
  const { data: invoice, isLoading, isError, error, refetch } = useQuery({
    queryKey: invoiceQueryKey(invoiceId),
    queryFn: () => api.get<InvoiceDetail>(`/api/billing/invoices/${invoiceId}`),
  });

  const toolbar = (
    <div className="flex items-center justify-between gap-3 print:hidden">
      <Button asChild variant="ghost" icon={<ArrowLeft />}>
        <Link href="/billing?tab=invoices">All invoices</Link>
      </Button>
      {invoice && (
        <Button icon={<Printer />} onClick={() => window.print()}>
          Print / Save PDF
        </Button>
      )}
    </div>
  );

  if (isLoading) {
    return (
      <div className="space-y-4">
        {toolbar}
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (isError || !invoice) {
    return (
      <div className="space-y-4">
        {toolbar}
        <Card className="p-6">
          <PageError
            description={error instanceof ApiError ? error.message : "Couldn't load this invoice."}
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

  const { hotel, totals } = invoice;
  const balance = Number(totals.balance);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {toolbar}
      <Card className="space-y-8 p-8 print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <h1 className="text-xl font-semibold text-foreground">{hotel.name}</h1>
            <p className="text-sm text-muted-foreground">
              {hotel.address}, {hotel.city}
            </p>
            {(hotel.phone || hotel.email) && (
              <p className="text-sm text-muted-foreground">{[hotel.phone, hotel.email].filter(Boolean).join(" · ")}</p>
            )}
            {hotel.vatRegistrationNo && (
              <p className="text-sm text-muted-foreground">BIN: {hotel.vatRegistrationNo}</p>
            )}
          </div>
          <div className="text-right">
            <p className="text-sm font-medium uppercase tracking-wide text-muted-foreground">Invoice</p>
            <p className="text-lg font-semibold text-foreground">{invoice.number}</p>
            <p className="text-sm text-muted-foreground">{formatDateTime(invoice.issuedAt)}</p>
          </div>
        </header>

        <section className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Billed to</p>
            <p className="font-medium text-foreground">{invoice.guest.name}</p>
            <p className="text-muted-foreground">{invoice.guest.phone}</p>
            {invoice.guest.email && <p className="text-muted-foreground">{invoice.guest.email}</p>}
          </div>
          <div className="sm:text-right">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Stay</p>
            <p className="font-medium text-foreground">Room {invoice.roomNumber}</p>
            <p className="text-muted-foreground">
              {formatCalendarDate(invoice.checkInDate)} → {formatCalendarDate(invoice.checkOutDate)}
            </p>
          </div>
        </section>

        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th className="py-2 font-medium">Description</th>
              <th className="py-2 text-right font-medium">Qty</th>
              <th className="py-2 text-right font-medium">Unit price</th>
              <th className="py-2 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            {invoice.lines.map((line, index) => (
              <tr key={index} className="border-b border-border/60">
                <td className="py-2 pr-4 text-foreground">{line.description}</td>
                <td className="py-2 text-right">{line.quantity}</td>
                <td className="py-2 text-right">{formatMoney(line.unitPrice)}</td>
                <td className="py-2 text-right">{formatMoney(line.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <section className="ml-auto w-full max-w-xs space-y-1.5 text-sm">
          <Row label="Subtotal" value={totals.subtotal} />
          <Row label={`Service charge (${Number(totals.serviceChargeRate)}%)`} value={totals.serviceCharge} />
          <Row label={`VAT (${Number(totals.vatRate)}%)`} value={totals.vatAmount} />
          <div className="flex justify-between border-t border-border pt-2 text-base font-semibold text-foreground">
            <span>Total</span>
            <span>{formatMoney(totals.total)}</span>
          </div>
          <Row label="Paid" value={totals.paid} />
          {Number(totals.refunded) > 0 && <Row label="Refunded" value={totals.refunded} />}
          <div className="flex justify-between font-semibold text-foreground">
            <span>{balance < 0 ? "Owed to guest" : "Balance due"}</span>
            <span>{formatMoney(String(Math.abs(balance)))}</span>
          </div>
        </section>

        {invoice.payments.length > 0 && (
          <section className="space-y-2 text-sm">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Payments</p>
            <ul className="space-y-1">
              {invoice.payments.map((p) => (
                <li key={p.id} className="flex justify-between gap-4 text-muted-foreground">
                  <span>
                    {formatDateTime(p.receivedAt)} · {PAYMENT_METHOD_LABEL[p.method]}
                    {p.type === "REFUND" && " (refund)"}
                    {p.reference && ` · ${p.reference}`}
                  </span>
                  <span>
                    {p.type === "REFUND" ? "−" : ""}
                    {formatMoney(p.amount)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <footer className="border-t border-border pt-4 text-xs text-muted-foreground">
          Issued by {invoice.issuedBy}. Thank you for staying with {hotel.name}.
        </footer>
      </Card>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-muted-foreground">
      <span>{label}</span>
      <span>{formatMoney(value)}</span>
    </div>
  );
}
