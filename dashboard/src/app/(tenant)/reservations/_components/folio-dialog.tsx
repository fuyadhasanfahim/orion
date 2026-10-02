"use client";

import * as React from "react";
import Link from "next/link";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgePercent, Ban, FileText, Plus, Printer, Receipt } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/ui/form-field";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert } from "@/components/ui/alert";
import { ConfirmModal } from "@/components/ui/modal";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { formatMoney, formatSignedMoney } from "@/lib/format-currency";
import { formatCalendarDate, formatDateTime } from "@/lib/format-date";
import {
  CHARGE_CATEGORY_LABEL,
  COMPANIES_QUERY_KEY,
  INVOICES_QUERY_KEY,
  OPEN_FOLIOS_QUERY_KEY,
  PAYMENT_METHOD_LABEL,
  folioQueryKey,
  type ChargeCategory,
  type Company,
  type Folio,
  type PaymentMethod,
  type VoidInfo,
} from "@/lib/billing";
import { STATS_QUERY_KEY } from "@/app/(tenant)/_components/page-stats";
import { IconButton } from "@/components/ui/icon-button";
import { useT } from "@/lib/i18n/provider";

const MONEY = /^\d{1,10}(\.\d{1,2})?$/;
const moneyField = z
  .string()
  .trim()
  .regex(MONEY, "Enter an amount like 1500 or 1500.50")
  .refine((v) => Number(v) > 0, "Must be more than 0");

const chargeSchema = z.object({
  category: z.enum(["FOOD_BEVERAGE", "LAUNDRY", "MINIBAR", "EXTRA_BED", "TRANSPORT", "OTHER"]),
  description: z.string().trim().min(1, "Enter a description").max(200),
  quantity: z.number({ message: "Enter a quantity" }).int().min(1).max(1000),
  unitPrice: z.string().trim().regex(MONEY, "Enter a price like 250 or 250.50"),
});
type ChargeValues = z.infer<typeof chargeSchema>;
const EMPTY_CHARGE: ChargeValues = { category: "FOOD_BEVERAGE", description: "", quantity: 1, unitPrice: "" };

const paymentSchema = z
  .object({
    type: z.enum(["PAYMENT", "REFUND"]),
    method: z.enum(["CASH", "BKASH", "NAGAD", "ROCKET", "CARD", "BANK_TRANSFER", "CITY_LEDGER"]),
    companyId: z.string(),
    amount: moneyField,
    reference: z.string().trim().max(100).optional(),
  })
  .refine((v) => v.method !== "CITY_LEDGER" || v.companyId, {
    message: "Pick the company",
    path: ["companyId"],
  })
  .refine((v) => v.method !== "CITY_LEDGER" || v.type === "PAYMENT", {
    message: "Refunds can't go to a company account",
    path: ["method"],
  });
type PaymentValues = z.infer<typeof paymentSchema>;

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

function VoidedNote({ voided }: { voided: VoidInfo }) {
  return (
    <p className="text-xs text-destructive">
      Voided by {voided.by} · {voided.reason}
    </p>
  );
}

/**
 * A stay's folio: room charge + extra charges, payments/refunds, and live
 * totals (all computed server-side). Charges lock once the invoice is
 * issued; payments stay open so the balance can still be settled.
 */
export function FolioDialog({
  reservationId,
  onOpenChange,
  canBill,
  canVoid,
  canDiscount = false,
}: {
  /** null = closed. */
  reservationId: string | null;
  onOpenChange: (open: boolean) => void;
  canBill: boolean;
  canVoid: boolean;
  canDiscount?: boolean;
}) {
  const t = useT();
  const queryClient = useQueryClient();
  const open = reservationId !== null;
  const [voiding, setVoiding] = React.useState<{ kind: "charges" | "payments"; id: string; label: string } | null>(
    null,
  );
  const [voidReason, setVoidReason] = React.useState("");
  const [voidBusy, setVoidBusy] = React.useState(false);
  const [issueOpen, setIssueOpen] = React.useState(false);
  const [issueBusy, setIssueBusy] = React.useState(false);

  const {
    data: folio,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: folioQueryKey(reservationId ?? ""),
    queryFn: () => api.get<Folio>(`/api/billing/reservations/${reservationId}/folio`),
    enabled: open,
  });

  const chargeForm = useForm<ChargeValues>({ resolver: zodResolver(chargeSchema), defaultValues: EMPTY_CHARGE });
  const paymentForm = useForm<PaymentValues>({
    resolver: zodResolver(paymentSchema),
    defaultValues: { type: "PAYMENT", method: "CASH", companyId: "", amount: "", reference: "" },
  });
  const paymentMethod = useWatch({ control: paymentForm.control, name: "method" });
  // Company accounts for "charge to company" (city ledger).
  const { data: companiesData } = useQuery({
    queryKey: COMPANIES_QUERY_KEY,
    queryFn: () => api.get<{ companies: Company[] }>("/api/companies"),
    enabled: open,
  });
  const companies = companiesData?.companies ?? [];

  // Every mutation returns the fresh folio — write it straight to the cache.
  async function applyFolio(next: Folio) {
    queryClient.setQueryData(folioQueryKey(next.reservation.id), next);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: INVOICES_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: STATS_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: OPEN_FOLIOS_QUERY_KEY }),
    ]);
  }

  async function onAddCharge(values: ChargeValues) {
    try {
      await applyFolio(await api.post<Folio>(`/api/billing/reservations/${reservationId}/charges`, values));
      toast.success("Charge added.");
      chargeForm.reset({ ...EMPTY_CHARGE, category: values.category });
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't add the charge. Please try again."));
    }
  }

  async function onRecordPayment(values: PaymentValues) {
    try {
      await applyFolio(
        await api.post<Folio>(`/api/billing/reservations/${reservationId}/payments`, {
          ...values,
          companyId: values.method === "CITY_LEDGER" ? values.companyId : undefined,
          reference: values.reference || undefined,
        }),
      );
      toast.success(values.type === "REFUND" ? "Refund recorded." : "Payment recorded.");
      paymentForm.reset({ type: "PAYMENT", method: values.method, companyId: values.companyId, amount: "", reference: "" });
      await queryClient.invalidateQueries({ queryKey: COMPANIES_QUERY_KEY });
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't record the payment. Please try again."));
    }
  }

  async function onVoid() {
    if (!voiding || !voidReason.trim()) return;
    setVoidBusy(true);
    try {
      await applyFolio(
        await api.post<Folio>(`/api/billing/reservations/${reservationId}/${voiding.kind}/${voiding.id}/void`, {
          reason: voidReason.trim(),
        }),
      );
      toast.success("Entry voided.");
      setVoiding(null);
      setVoidReason("");
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't void this entry. Please try again."));
    } finally {
      setVoidBusy(false);
    }
  }

  async function onIssueInvoice() {
    setIssueBusy(true);
    try {
      const next = await api.post<Folio>(`/api/billing/reservations/${reservationId}/invoice`);
      await applyFolio(next);
      toast.success(`Invoice ${next.invoice?.number} issued.`);
      setIssueOpen(false);
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't issue the invoice. Please try again."));
    } finally {
      setIssueBusy(false);
    }
  }

  const balance = folio ? Number(folio.totals.balance) : 0;
  // The server decides when a stay can be invoiced and says why not.
  const showIssue = canBill && folio && !folio.invoice;
  const issueReady = folio?.invoiceBlockedReason === null;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent size="xl">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2">
              {t("Folio")}
              {folio && (
                <span className="font-normal text-muted-foreground">
                  · {folio.reservation.guestName} · Room {folio.reservation.roomNumber}
                </span>
              )}
              {folio?.invoice && (
                <Badge variant="info" dot>
                  {folio.invoice.number}
                </Badge>
              )}
            </DialogTitle>
            <DialogDescription>
              {folio
                ? `${formatCalendarDate(folio.reservation.checkInDate)} → ${formatCalendarDate(folio.reservation.checkOutDate)}`
                : "Charges, payments, and balance for this stay."}
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="space-y-6">
            {isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            ) : isError || !folio ? (
              <Alert variant="destructive" title={t("Couldn't load this folio")}>
                <Button variant="outline" size="sm" className="mt-2" onClick={() => refetch()}>
                  {t("Retry")}
                </Button>
              </Alert>
            ) : (
              <>
                {/* Where this stay is in the billing flow, and what happens next. */}
                {folio.invoice ? (
                  <Alert variant="info" title={`Invoice ${folio.invoice.number} issued`}>
                    {t("Charges are locked. Payments can still be recorded here to settle the balance — they show on the invoice automatically.")}
                  </Alert>
                ) : issueReady ? (
                  <Alert variant="success" title={t("Ready to invoice")}>
                    {t("Add any last charges, then issue the final invoice (usually at check-out). It will appear under Billing → Invoices.")}
                  </Alert>
                ) : (
                  <Alert variant="info" title={t("Not invoiced yet")}>
                    {folio.invoiceBlockedReason} Everything recorded here stays on this folio and goes onto the invoice
                    when it&rsquo;s issued.
                  </Alert>
                )}

                {/* At-a-glance money — the detailed breakdown is at the bottom. */}
                <div className="grid grid-cols-3 gap-3">
                  <SummaryTile label={t("Total")} value={formatMoney(folio.totals.total)} />
                  <SummaryTile label={t("Paid")} value={formatMoney(folio.totals.paid)} />
                  <SummaryTile
                    label={balance < 0 ? "Owed to guest" : "Balance due"}
                    value={formatMoney(String(Math.abs(balance)))}
                    tone={balance > 0 ? "due" : balance < 0 ? "owed" : "settled"}
                  />
                </div>

                {/* ── Charges ── */}
                <section className="space-y-3">
                  <h3 className="text-sm font-semibold text-foreground">{t("Charges")}</h3>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("Date")}</TableHead>
                        <TableHead>{t("Description")}</TableHead>
                        <TableHead className="text-right">{t("Qty")}</TableHead>
                        <TableHead className="text-right">{t("Unit")}</TableHead>
                        <TableHead className="text-right">{t("Amount")}</TableHead>
                        {canVoid && !folio.locked && <TableHead className="w-0" />}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {folio.roomCharges.map((line) => (
                        <TableRow key={line.description}>
                          <TableCell className="text-muted-foreground">—</TableCell>
                          <TableCell>
                            {line.description}
                            {line.quantity === 0 && (
                              <p className="text-xs text-muted-foreground">{t("No room charge for a cancelled/no-show stay")}</p>
                            )}
                          </TableCell>
                          <TableCell className="text-right">{line.quantity}</TableCell>
                          <TableCell className="text-right">{formatMoney(line.unitPrice)}</TableCell>
                          <TableCell className="text-right">{formatMoney(line.amount)}</TableCell>
                          {canVoid && !folio.locked && <TableCell />}
                        </TableRow>
                      ))}
                      {folio.charges.map((charge) => (
                        <TableRow key={charge.id} className={cn(charge.voided && "opacity-60")}>
                          <TableCell>{formatCalendarDate(charge.serviceDate)}</TableCell>
                          <TableCell>
                            <span className={cn(charge.voided && "line-through")}>{charge.description}</span>
                            <p className="text-xs text-muted-foreground">
                              {CHARGE_CATEGORY_LABEL[charge.category]} · by {charge.postedBy}
                            </p>
                            {charge.voided && <VoidedNote voided={charge.voided} />}
                          </TableCell>
                          <TableCell className="text-right">{charge.quantity}</TableCell>
                          <TableCell className="text-right">{formatSignedMoney(charge.unitPrice)}</TableCell>
                          <TableCell
                            className={cn(
                              "text-right",
                              charge.voided && "line-through",
                              charge.category === "DISCOUNT" && "text-success",
                            )}
                          >
                            {formatSignedMoney(charge.amount)}
                          </TableCell>
                          {canVoid && !folio.locked && (
                            <TableCell>
                              {!charge.voided && (
                                <IconButton
                                  label={t("Void charge")}
                                  icon={<Ban />}
                                  onClick={() =>
                                    setVoiding({ kind: "charges", id: charge.id, label: charge.description })
                                  }
                                />
                              )}
                            </TableCell>
                          )}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>

                  {canBill && !folio.locked && (
                    <form
                      onSubmit={chargeForm.handleSubmit(onAddCharge)}
                      noValidate
                      className="grid grid-cols-1 gap-3 rounded-lg border border-border p-3 sm:grid-cols-[10rem_1fr_5rem_8rem_auto] sm:items-start"
                    >
                      <FormField label={t("Category")} error={chargeForm.formState.errors.category?.message}>
                        <Controller
                          control={chargeForm.control}
                          name="category"
                          render={({ field }) => (
                            <Select value={field.value} onValueChange={field.onChange}>
                              <SelectTrigger>{CHARGE_CATEGORY_LABEL[field.value as ChargeCategory]}</SelectTrigger>
                              <SelectContent>
                                {Object.entries(CHARGE_CATEGORY_LABEL)
                                  .filter(([value]) => value !== "DISCOUNT")
                                  .map(([value, label]) => (
                                    <SelectItem key={value} value={value}>
                                      {label}
                                    </SelectItem>
                                  ))}
                              </SelectContent>
                            </Select>
                          )}
                        />
                      </FormField>
                      <FormField label={t("Description")} error={chargeForm.formState.errors.description?.message}>
                        <Input placeholder={t("Room service dinner")} {...chargeForm.register("description")} />
                      </FormField>
                      <FormField label={t("Qty")} error={chargeForm.formState.errors.quantity?.message}>
                        <Input type="number" min={1} {...chargeForm.register("quantity", { valueAsNumber: true })} />
                      </FormField>
                      <FormField label={t("Unit price (৳)")} error={chargeForm.formState.errors.unitPrice?.message}>
                        <Input inputMode="decimal" placeholder="0.00" {...chargeForm.register("unitPrice")} />
                      </FormField>
                      <Button
                        type="submit"
                        icon={<Plus />}
                        className="sm:mt-6"
                        loading={chargeForm.formState.isSubmitting}
                        loadingText={t("Adding…")}
                      >
                        {t("Add")}
                      </Button>
                    </form>
                  )}
                </section>

                {canDiscount && !folio.locked && (
                  <DiscountForm reservationId={folio.reservation.id} onApplied={applyFolio} />
                )}

                {/* ── Payments ── */}
                <section className="space-y-3">
                  <h3 className="text-sm font-semibold text-foreground">{t("Payments")}</h3>
                  {folio.payments.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{t("No payments yet.")}</p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t("Received")}</TableHead>
                          <TableHead>{t("Method")}</TableHead>
                          <TableHead>{t("Receipt / reference")}</TableHead>
                          <TableHead className="text-right">{t("Amount")}</TableHead>
                          <TableHead className="w-0" />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {folio.payments.map((payment) => (
                          <TableRow key={payment.id} className={cn(payment.voided && "opacity-60")}>
                            <TableCell>
                              {formatDateTime(payment.receivedAt)}
                              <p className="text-xs text-muted-foreground">by {payment.receivedBy}</p>
                              {payment.voided && <VoidedNote voided={payment.voided} />}
                            </TableCell>
                            <TableCell>
                              {PAYMENT_METHOD_LABEL[payment.method]}
                              {payment.companyId &&
                                ` · ${companies.find((c) => c.id === payment.companyId)?.name ?? "company"}`}
                              {payment.type === "REFUND" && (
                                <Badge variant="warning" className="ml-2">
                                  {t("Refund")}
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell>
                              <p className="text-sm tabular-nums text-foreground">{payment.receiptNumber ?? "—"}</p>
                              {payment.reference && (
                                <p className="text-xs text-muted-foreground">{payment.reference}</p>
                              )}
                            </TableCell>
                            <TableCell className={cn("text-right", payment.voided && "line-through")}>
                              {payment.type === "REFUND" ? "−" : ""}
                              {formatMoney(payment.amount)}
                            </TableCell>
                            <TableCell>
                              <div className="flex justify-end gap-1">
                                {payment.receiptNumber && (
                                  <IconButton
                                    label={t("Print receipt")}
                                    icon={<Printer />}
                                    href={`/billing/receipts/${payment.id}`}
                                  />
                                )}
                                {canVoid && !payment.voided && (
                                  <IconButton
                                    label={t("Void payment")}
                                    icon={<Ban />}
                                    onClick={() =>
                                      setVoiding({
                                        kind: "payments",
                                        id: payment.id,
                                        label: `${PAYMENT_METHOD_LABEL[payment.method]} ${formatMoney(payment.amount)}`,
                                      })
                                    }
                                  />
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}

                  {canBill && (
                    <form
                      onSubmit={paymentForm.handleSubmit(onRecordPayment)}
                      noValidate
                      className="grid grid-cols-1 gap-3 rounded-lg border border-border p-3 sm:grid-cols-[8rem_9rem_8rem_1fr_auto] sm:items-start"
                    >
                      <FormField label={t("Type")}>
                        <Controller
                          control={paymentForm.control}
                          name="type"
                          render={({ field }) => (
                            <Select value={field.value} onValueChange={field.onChange}>
                              <SelectTrigger>{field.value === "REFUND" ? "Refund" : "Payment"}</SelectTrigger>
                              <SelectContent>
                                <SelectItem value="PAYMENT">{t("Payment")}</SelectItem>
                                <SelectItem value="REFUND">{t("Refund")}</SelectItem>
                              </SelectContent>
                            </Select>
                          )}
                        />
                      </FormField>
                      <FormField label={t("Method")}>
                        <Controller
                          control={paymentForm.control}
                          name="method"
                          render={({ field }) => (
                            <Select value={field.value} onValueChange={field.onChange}>
                              <SelectTrigger>{PAYMENT_METHOD_LABEL[field.value as PaymentMethod]}</SelectTrigger>
                              <SelectContent>
                                {Object.entries(PAYMENT_METHOD_LABEL).map(([value, label]) => (
                                  <SelectItem key={value} value={value}>
                                    {label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        />
                      </FormField>
                      <FormField label={t("Amount (৳)")} error={paymentForm.formState.errors.amount?.message}>
                        <Input inputMode="decimal" placeholder="0.00" {...paymentForm.register("amount")} />
                      </FormField>
                      <FormField label={t("Reference")} optional error={paymentForm.formState.errors.reference?.message}>
                        <Input placeholder="bKash TrxID, card slip…" {...paymentForm.register("reference")} />
                      </FormField>
                      <Button
                        type="submit"
                        icon={<Receipt />}
                        className="sm:mt-6"
                        loading={paymentForm.formState.isSubmitting}
                        loadingText={t("Saving…")}
                      >
                        {t("Record")}
                      </Button>
                      {paymentMethod === "CITY_LEDGER" && (
                        <FormField
                          label={t("Company")}
                          error={paymentForm.formState.errors.companyId?.message}
                          className="sm:col-span-4"
                        >
                          <Controller
                            control={paymentForm.control}
                            name="companyId"
                            render={({ field }) => (
                              <Select value={field.value} onValueChange={field.onChange}>
                                <SelectTrigger>
                                  {companies.find((c) => c.id === field.value)?.name ??
                                    (companies.length ? "Pick a company" : "No company accounts yet")}
                                </SelectTrigger>
                                <SelectContent>
                                  {companies
                                    .filter((c) => c.active)
                                    .map((c) => (
                                      <SelectItem key={c.id} value={c.id}>
                                        {c.name} · owes {formatMoney(c.balance)}
                                      </SelectItem>
                                    ))}
                                </SelectContent>
                              </Select>
                            )}
                          />
                        </FormField>
                      )}
                      {balance > 0 && (
                        <Button
                          type="button"
                          variant="link"
                          className="sm:col-span-5 sm:justify-self-start"
                          onClick={() => paymentForm.setValue("amount", folio.totals.balance, { shouldValidate: true })}
                        >
                          Fill full balance ({formatMoney(folio.totals.balance)})
                        </Button>
                      )}
                    </form>
                  )}
                </section>

                {/* ── Totals ── */}
                <section className="ml-auto w-full max-w-sm space-y-1.5 rounded-lg bg-muted/50 p-4 text-sm">
                  <TotalRow label={t("Subtotal")} value={folio.totals.subtotal} />
                  <TotalRow
                    label={`Service charge (${Number(folio.totals.serviceChargeRate)}%)`}
                    value={folio.totals.serviceCharge}
                  />
                  <TotalRow label={`VAT (${Number(folio.totals.vatRate)}%)`} value={folio.totals.vatAmount} />
                  <TotalRow label={t("Total")} value={folio.totals.total} strong />
                  <TotalRow label={t("Paid")} value={folio.totals.paid} />
                  {Number(folio.totals.refunded) > 0 && <TotalRow label={t("Refunded")} value={folio.totals.refunded} />}
                  <div
                    className={cn(
                      "flex justify-between border-t border-border pt-2 text-base font-semibold",
                      balance > 0 ? "text-destructive" : balance < 0 ? "text-warning" : "text-success",
                    )}
                  >
                    <span>{balance < 0 ? "Owed to guest" : "Balance due"}</span>
                    <span>{formatMoney(String(Math.abs(balance)))}</span>
                  </div>
                </section>
              </>
            )}
          </DialogBody>

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                {t("Close")}
              </Button>
            </DialogClose>
            {folio?.invoice && (
              <Button asChild variant="outline" icon={<FileText />}>
                <Link href={`/billing/invoices/${folio.invoice.id}`}>{t("View invoice")}</Link>
              </Button>
            )}
            {showIssue && (
              <Button
                icon={<FileText />}
                disabled={!issueReady}
                title={folio.invoiceBlockedReason ?? undefined}
                onClick={() => setIssueOpen(true)}
              >
                {t("Issue invoice")}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmModal
        open={issueOpen}
        onOpenChange={setIssueOpen}
        title={t("Issue the final invoice?")}
        description={
          folio
            ? `Total ${formatMoney(folio.totals.total)}. Charges and the stay's dates will be locked; payments can still be recorded.`
            : undefined
        }
        confirmText={t("Issue invoice")}
        loading={issueBusy}
        onConfirm={onIssueInvoice}
      />

      <Dialog open={voiding !== null} onOpenChange={(next) => !next && setVoiding(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{t("Void entry")}</DialogTitle>
            <DialogDescription>
              {voiding?.label} stays on the folio as history but no longer counts. This can&rsquo;t be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <FormField label={t("Reason")} required>
              <Textarea
                rows={3}
                placeholder={t("Posted to the wrong room")}
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
              />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                {t("Cancel")}
              </Button>
            </DialogClose>
            <Button variant="destructive" disabled={!voidReason.trim()} loading={voidBusy} onClick={onVoid}>
              {t("Void")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Percentage or fixed discount with a reason; the server caps it at the subtotal. */
function DiscountForm({ reservationId, onApplied }: { reservationId: string; onApplied: (f: Folio) => Promise<void> }) {
  const t = useT();
  const [open, setOpen] = React.useState(false);
  const [kind, setKind] = React.useState<"PERCENT" | "AMOUNT">("PERCENT");
  const [value, setValue] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const valid = MONEY.test(value) && Number(value) > 0 && reason.trim() !== "";

  if (!open) {
    return (
      <Button variant="outline" size="sm" icon={<BadgePercent />} onClick={() => setOpen(true)}>
        {t("Apply discount")}
      </Button>
    );
  }

  async function apply() {
    setBusy(true);
    try {
      await onApplied(
        await api.post<Folio>(`/api/billing/reservations/${reservationId}/discounts`, { kind, value, reason }),
      );
      toast.success("Discount applied.");
      setValue("");
      setReason("");
      setOpen(false);
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't apply the discount."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-3 rounded-lg border border-success/30 bg-success/5 p-3 sm:grid-cols-[auto_8rem_1fr_auto] sm:items-end">
      {/* Not a FormField: it would pass `invalid` down onto the plain div. */}
      <div className="space-y-1.5">
        <span className="block text-sm font-medium text-foreground">{t("Discount")}</span>
        <div
          role="radiogroup"
          aria-label={t("Discount type")}
          className="inline-flex rounded-lg border border-border bg-surface-muted p-0.5"
        >
          {(
            [
              ["PERCENT", "%"],
              ["AMOUNT", "৳"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={kind === k}
              onClick={() => setKind(k)}
              className={cn(
                "h-7 w-9 rounded-md text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring",
                kind === k ? "bg-tab-active text-foreground shadow-sm" : "text-muted-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <FormField label={kind === "PERCENT" ? "Percent" : "Amount (৳)"}>
        <Input
          inputMode="decimal"
          placeholder={kind === "PERCENT" ? "10" : "500"}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </FormField>
      <FormField label={t("Reason")}>
        <Input
          placeholder={t("Loyal guest, complaint, corporate rate…")}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </FormField>
      <div className="flex gap-2">
        <Button variant="ghost" onClick={() => setOpen(false)}>
          {t("Cancel")}
        </Button>
        <Button icon={<BadgePercent />} disabled={!valid} loading={busy} loadingText={t("Applying…")} onClick={apply}>
          {t("Apply")}
        </Button>
      </div>
    </div>
  );
}

function TotalRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between", strong ? "font-semibold text-foreground" : "text-muted-foreground")}>
      <span>{label}</span>
      <span>{formatMoney(value)}</span>
    </div>
  );
}

function SummaryTile({ label, value, tone }: { label: string; value: string; tone?: "due" | "owed" | "settled" }) {
  return (
    <div className="rounded-lg border border-border px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={cn(
          "text-base font-semibold text-foreground",
          tone === "due" && "text-destructive",
          tone === "owed" && "text-warning",
          tone === "settled" && "text-success",
        )}
      >
        {value}
      </p>
    </div>
  );
}
