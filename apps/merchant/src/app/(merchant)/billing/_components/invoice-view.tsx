"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Ban, Mail, Printer } from "lucide-react";
import { Card } from "@orion/ui/card";
import { Button } from "@orion/ui/button";
import { Skeleton } from "@orion/ui/skeleton";
import { Alert, PageError } from "@orion/ui/alert";
import { Textarea } from "@orion/ui/textarea";
import { FormField } from "@orion/ui/form-field";
import { Input } from "@orion/ui/input";
import { toast } from "@orion/ui/toast";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@orion/ui/dialog";
import { STATS_QUERY_KEY } from "@/app/(merchant)/_components/page-stats";
import { ExportFooter } from "@/app/(merchant)/_components/export-footer";
import type { ExportBranding } from "@/lib/export-branding";
import { api, ApiError } from "@orion/shared/api/client";
import { formatMoney, formatSignedMoney } from "@orion/shared/format-currency";
import { formatCalendarDate, formatDateTime } from "@orion/shared/format-date";
import {
  INVOICES_QUERY_KEY,
  OPEN_FOLIOS_QUERY_KEY,
  PAYMENT_METHOD_LABEL,
  folioQueryKey,
  invoiceQueryKey,
  type InvoiceDetail,
} from "@orion/shared/billing";

/**
 * The printable invoice. "Print / Save PDF" uses the browser's print dialog;
 * the app chrome (sidebar, header, this toolbar) is hidden in print via
 * `print:hidden`, so the page prints as a clean A4 bill.
 */
export function InvoiceView({ invoiceId, canVoid, branding }: {
  invoiceId: string;
  canVoid: boolean;
  branding: ExportBranding;
}) {
  const queryClient = useQueryClient();
  const [voidOpen, setVoidOpen] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [voiding, setVoiding] = React.useState(false);
  const {
    data: invoice,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: invoiceQueryKey(invoiceId),
    queryFn: () => api.get<InvoiceDetail>(`/api/billing/invoices/${invoiceId}`),
  });

  const toolbar = (
    <div className="flex items-center justify-between gap-3 print:hidden">
      <Button asChild variant="ghost" icon={<ArrowLeft />}>
        <Link href="/billing?tab=invoices">All invoices</Link>
      </Button>
      {invoice && (
        <div className="flex gap-2">
          {canVoid && !invoice.voided && (
            <Button variant="outline" icon={<Ban />} onClick={() => setVoidOpen(true)}>
              Void invoice
            </Button>
          )}
          {!invoice.voided && <EmailInvoiceButton invoiceId={invoice.id} guestEmail={invoice.guest.email} />}
          <Button icon={<Printer />} onClick={() => window.print()}>
            Print / Save PDF
          </Button>
        </div>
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

  async function voidIt() {
    setVoiding(true);
    try {
      await api.post(`/api/billing/invoices/${invoiceId}/void`, { reason: reason.trim() });
      toast.success(`Invoice ${invoice!.number} voided. The folio is open again.`);
      await Promise.all(
        [
          invoiceQueryKey(invoiceId),
          INVOICES_QUERY_KEY,
          OPEN_FOLIOS_QUERY_KEY,
          folioQueryKey(invoice!.reservationId),
          STATS_QUERY_KEY,
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
      setVoidOpen(false);
      setReason("");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't void this invoice.");
    } finally {
      setVoiding(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {toolbar}
      {invoice.voided && (
        <Alert variant="destructive" title={`This invoice is void`}>
          Voided by {invoice.voided.by} on {formatDateTime(invoice.voided.at)} — {invoice.voided.reason}. The stay was
          reopened for a corrected invoice.
        </Alert>
      )}
      <Card className="relative space-y-8 overflow-hidden p-8 print:border-0 print:p-0 print:shadow-none">
        {invoice.voided && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-12 rounded-lg border-4 border-destructive/40 px-6 py-2 text-6xl font-black tracking-widest text-destructive/30"
          >
            VOID
          </span>
        )}
        <header className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <h1 className="text-xl font-semibold text-foreground">{hotel.name}</h1>
            <p className="text-sm text-muted-foreground">
              {hotel.address}, {hotel.city}
            </p>
            {(hotel.phone || hotel.email) && (
              <p className="text-sm text-muted-foreground">{[hotel.phone, hotel.email].filter(Boolean).join(" · ")}</p>
            )}
            {hotel.vatRegistrationNo && <p className="text-sm text-muted-foreground">BIN: {hotel.vatRegistrationNo}</p>}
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
                <td className="py-2 text-right">{formatSignedMoney(line.unitPrice)}</td>
                <td className="py-2 text-right">{formatSignedMoney(line.amount)}</td>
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
          {invoice.voided ? (
            <div className="flex justify-between font-semibold text-muted-foreground">
              <span>Balance due</span>
              <span>Void — see the reissued invoice</span>
            </div>
          ) : (
            <div className="flex justify-between font-semibold text-foreground">
              <span>{balance < 0 ? "Owed to guest" : "Balance due"}</span>
              <span>{formatMoney(String(Math.abs(balance)))}</span>
            </div>
          )}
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

        <p className="text-xs text-muted-foreground">
          Issued by {invoice.issuedBy}. Thank you for staying with {hotel.name}.
        </p>
        <ExportFooter {...branding} />
      </Card>
      <Dialog open={voidOpen} onOpenChange={setVoidOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Void invoice {invoice.number}?</DialogTitle>
            <DialogDescription>
              It stays on record marked VOID, and the stay&rsquo;s folio reopens so you can correct it and issue a new
              invoice (it gets the next number). Payments aren&rsquo;t affected.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <FormField label="Reason" required>
              <Textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Wrong discount applied"
              />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost">Cancel</Button>
            </DialogClose>
            <Button variant="destructive" disabled={!reason.trim()} loading={voiding} onClick={voidIt}>
              Void invoice
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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

function EmailInvoiceButton({ invoiceId, guestEmail }: { invoiceId: string; guestEmail: string | null }) {
  const [open, setOpen] = React.useState(false);
  const [to, setTo] = React.useState(guestEmail ?? "");
  const [busy, setBusy] = React.useState(false);

  async function send() {
    setBusy(true);
    try {
      const sent = await api.post<{ to: string }>(`/api/billing/invoices/${invoiceId}/email`, { to });
      toast.success(`Invoice emailed to ${sent.to}.`);
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't email the invoice.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button variant="outline" icon={<Mail />} onClick={() => setOpen(true)}>
        Email
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Email invoice</DialogTitle>
            <DialogDescription>Sent from the hotel with every line and total.</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <FormField label="Send to" required>
              <Input type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="guest@example.com" />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancel
              </Button>
            </DialogClose>
            <Button icon={<Mail />} disabled={!to.trim()} loading={busy} loadingText="Sending…" onClick={send}>
              Send
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
