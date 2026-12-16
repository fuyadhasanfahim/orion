"use client";

import { TablePagination, useClientPagination } from "@orion/ui/pagination";
import * as React from "react";
import Link from "next/link";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgePercent, Ban, ChevronDown, CreditCard, FileText, Plus, Printer, RotateCcw } from "lucide-react";
import { Badge } from "@orion/ui/badge";
import { Button } from "@orion/ui/button";
import { Input } from "@orion/ui/input";
import { Textarea } from "@orion/ui/textarea";
import { FormField } from "@orion/ui/form-field";
import { Skeleton } from "@orion/ui/skeleton";
import { Alert } from "@orion/ui/alert";
import { ConfirmModal } from "@orion/ui/modal";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@orion/ui/select";
import { Combobox } from "@orion/ui/combobox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@orion/ui/tabs";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@orion/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter,
  DialogClose,
} from "@orion/ui/dialog";
import { toast } from "@orion/ui/toast";
import { api, ApiError } from "@orion/shared/api/client";
import { cn } from "@orion/shared/utils";
import { formatMoney, formatSignedMoney } from "@orion/shared/format-currency";
import { formatCalendarDate, formatDateTime } from "@orion/shared/format-date";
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
} from "@orion/shared/billing";
import { STATS_QUERY_KEY } from "@/app/(merchant)/_components/page-stats";
import { IconButton } from "@orion/ui/icon-button";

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
type FolioDialogProps = {
  reservationId: string | null;
  onOpenChange: (open: boolean) => void;
  canBill: boolean;
  canVoid: boolean;
  canDiscount?: boolean;
};

export function FolioDialog({ reservationId, ...props }: FolioDialogProps) {
  return reservationId === null ? null : <FolioSession key={reservationId} reservationId={reservationId} {...props} />;
}

function FolioSession({
  reservationId,
  onOpenChange,
  canBill,
  canVoid,
  canDiscount = false,
}: Omit<FolioDialogProps, "reservationId"> & { reservationId: string }) {
  const queryClient = useQueryClient();
  const [tab, setTab] = React.useState("charges");
  const [editor, setEditor] = React.useState<"charge" | "discount" | "pay" | "refund" | null>(null);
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
    queryKey: folioQueryKey(reservationId),
    queryFn: () => api.get<Folio>(`/api/billing/reservations/${reservationId}/folio`),
  });

  const charges = useClientPagination<Folio["roomCharges"][number] | Folio["charges"][number]>(
    [...(folio?.roomCharges ?? []), ...(folio?.charges ?? [])],
    "charge",
  );
  const payments = useClientPagination(folio?.payments ?? [], "payment");
  const roomChargeRows = charges.rows.filter((row) => !("serviceDate" in row));
  const extraChargeRows = charges.rows.filter((row) => "serviceDate" in row);

  const chargeForm = useForm<ChargeValues>({ resolver: zodResolver(chargeSchema), defaultValues: EMPTY_CHARGE });
  const paymentForm = useForm<PaymentValues>({
    resolver: zodResolver(paymentSchema),
    defaultValues: { type: "PAYMENT", method: "CASH", companyId: "", amount: "", reference: "" },
  });
  const paymentMethod = useWatch({ control: paymentForm.control, name: "method" });
  const savingEntry = chargeForm.formState.isSubmitting || paymentForm.formState.isSubmitting;
  const busy = savingEntry || issueBusy || voidBusy;
  const refund = editor === "refund";

  function openPayment(type: PaymentValues["type"]) {
    if (paymentForm.getValues("type") !== type) {
      const method = paymentForm.getValues("method");
      paymentForm.reset({
        type,
        method: type === "REFUND" && method === "CITY_LEDGER" ? "CASH" : method,
        companyId: "",
        amount: "",
        reference: "",
      });
    }
    setEditor(type === "REFUND" ? "refund" : "pay");
  }
  // Company accounts for "charge to company" (city ledger).
  const { data: companiesData } = useQuery({
    queryKey: COMPANIES_QUERY_KEY,
    queryFn: () => api.get<{ companies: Company[] }>("/api/companies"),
    enabled: Boolean(folio),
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
      setEditor(null);
    } catch (err) {
      chargeForm.setError("root", { message: errorMessage(err, "Couldn't add the charge. Please try again.") });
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
      paymentForm.reset({ type: values.type, method: values.method, companyId: values.companyId, amount: "", reference: "" });
      setEditor(null);
      await queryClient.invalidateQueries({ queryKey: COMPANIES_QUERY_KEY });
    } catch (err) {
      paymentForm.setError("root", { message: errorMessage(err, "Couldn't save this entry. Please try again.") });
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
      <Dialog open onOpenChange={(open) => !busy && onOpenChange(open)}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>{folio ? `Folio · ${folio.reservation.guestName}` : "Folio"}</DialogTitle>
            <DialogDescription>
              {folio
                ? `Room ${folio.reservation.roomNumber} · ${formatCalendarDate(folio.reservation.checkInDate)} – ${formatCalendarDate(folio.reservation.checkOutDate)}`
                : "Charges, payments, and balance for this stay."}
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="space-y-4">
            {isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            ) : isError || !folio ? (
              <Alert variant="destructive" title="Couldn't load this folio">
                <Button variant="outline" size="sm" className="mt-2" onClick={() => refetch()}>
                  Retry
                </Button>
              </Alert>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <SummaryTile
                    label={balance < 0 ? "Owed to guest" : balance > 0 ? "Balance due" : Number(folio.totals.total) > 0 ? "Settled" : "Balance"}
                    value={formatMoney(String(Math.abs(balance)))}
                    tone={balance > 0 ? "due" : balance < 0 ? "owed" : "settled"}
                    primary
                  />
                  <SummaryTile label="Stay total" value={formatMoney(folio.totals.total)} />
                  <SummaryTile label="Payments received" value={formatMoney(folio.totals.paid)} />
                </div>
                <details className="group rounded-lg border border-border px-3 py-2.5 text-sm">
                  <summary className="flex cursor-pointer list-none items-center justify-between rounded outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                    Tax &amp; totals
                    <ChevronDown aria-hidden="true" className="size-4 group-open:rotate-180" />
                  </summary>
                  <div className="mt-3 space-y-1.5 border-t border-border pt-3">
                    <TotalRow label="Subtotal" value={folio.totals.subtotal} />
                    <TotalRow label={`Service charge (${Number(folio.totals.serviceChargeRate)}%)`} value={folio.totals.serviceCharge} />
                    <TotalRow label={`VAT (${Number(folio.totals.vatRate)}%)`} value={folio.totals.vatAmount} />
                    <TotalRow label="Stay total" value={folio.totals.total} strong />
                    {Number(folio.totals.refunded) > 0 && <TotalRow label="Refunded" value={folio.totals.refunded} />}
                  </div>
                </details>

                <Tabs value={tab} onValueChange={(next) => {
                  if (busy) return;
                  setTab(next);
                  setEditor(null);
                }}>
                  <TabsList aria-label="Folio activity">
                    <TabsTrigger value="charges">Charges</TabsTrigger>
                    <TabsTrigger value="payments">Payments</TabsTrigger>
                  </TabsList>
                  <TabsContent value="charges" className="mt-3 space-y-3">
                    {folio.locked && <p className="text-sm text-muted-foreground">Charges are locked after invoicing.</p>}
                    {!folio.locked && (canBill || canDiscount) && (
                      <div className="flex flex-wrap gap-2">
                        {canBill && (
                          <Button type="button" variant="outline" icon={<Plus />} size="sm" disabled={busy} onClick={() => setEditor("charge")}>
                            Add charge
                          </Button>
                        )}
                        {canDiscount && (
                          <Button type="button" variant="ghost" icon={<BadgePercent />} size="sm" disabled={busy} onClick={() => setEditor("discount")}>
                            Apply discount
                          </Button>
                        )}
                      </div>
                    )}
                    {canBill && !folio.locked && editor === "charge" && (
                      <form
                        onSubmit={chargeForm.handleSubmit(onAddCharge)}
                        noValidate
                        className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-surface-muted/40 p-3 sm:grid-cols-2"
                      >
                        <Controller
                          control={chargeForm.control}
                          name="category"
                          render={({ field, fieldState }) => (
                            <Select value={field.value} onValueChange={field.onChange}>
                              <FormField label="Category" error={fieldState.error?.message}>
                                <SelectTrigger ref={field.ref} onBlur={field.onBlur}>
                                  {CHARGE_CATEGORY_LABEL[field.value as ChargeCategory]}
                                </SelectTrigger>
                              </FormField>
                              <SelectContent>
                                {Object.entries(CHARGE_CATEGORY_LABEL)
                                  .filter(([value]) => value !== "DISCOUNT")
                                  .map(([value, label]) => (
                                    <SelectItem key={value} value={value}>{label}</SelectItem>
                                  ))}
                              </SelectContent>
                            </Select>
                          )}
                        />
                        <FormField label="Description" error={chargeForm.formState.errors.description?.message}>
                          <Input autoFocus placeholder="Room service dinner" {...chargeForm.register("description")} />
                        </FormField>
                        <FormField label="Qty" error={chargeForm.formState.errors.quantity?.message}>
                          <Input type="number" min={1} {...chargeForm.register("quantity", { valueAsNumber: true })} />
                        </FormField>
                        <FormField label="Unit price (৳)" error={chargeForm.formState.errors.unitPrice?.message}>
                          <Input inputMode="decimal" placeholder="0.00" {...chargeForm.register("unitPrice")} />
                        </FormField>
                        {chargeForm.formState.errors.root?.message && (
                          <Alert variant="destructive" className="sm:col-span-2">{chargeForm.formState.errors.root.message}</Alert>
                        )}
                        <div className="flex justify-end gap-2 sm:col-span-2">
                          <Button type="button" variant="ghost" disabled={savingEntry} onClick={() => setEditor(null)}>Cancel</Button>
                          <Button type="submit" loading={savingEntry} loadingText="Adding…">Save charge</Button>
                        </div>
                      </form>
                    )}
                    {canDiscount && !folio.locked && editor === "discount" && (
                      <DiscountForm reservationId={folio.reservation.id} onApplied={applyFolio} onClose={() => setEditor(null)} />
                    )}
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Date</TableHead>
                          <TableHead>Description</TableHead>
                          <TableHead className="text-right">Qty</TableHead>
                          <TableHead className="text-right">Unit</TableHead>
                          <TableHead className="text-right">Amount</TableHead>
                          {canVoid && !folio.locked && <TableHead className="w-0" />}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {roomChargeRows.map((line) => (
                          <TableRow key={line.description}>
                            <TableCell className="text-muted-foreground">—</TableCell>
                            <TableCell>
                              {line.description}
                              {line.quantity === 0 && (
                                <p className="text-xs text-muted-foreground">No room charge for a cancelled/no-show stay</p>
                              )}
                            </TableCell>
                            <TableCell className="text-right">{line.quantity}</TableCell>
                            <TableCell className="text-right">{formatMoney(line.unitPrice)}</TableCell>
                            <TableCell className="text-right">{formatMoney(line.amount)}</TableCell>
                            {canVoid && !folio.locked && <TableCell />}
                          </TableRow>
                        ))}
                        {extraChargeRows.map((charge) => (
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
                                    label="Void charge"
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
                    <TablePagination state={charges} meta={charges.meta} />

                  </TabsContent>

                  <TabsContent value="payments" className="mt-3 space-y-3">
                    {canBill && (
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" variant="outline" icon={<CreditCard />} size="sm" disabled={busy} onClick={() => openPayment("PAYMENT")}>
                          Record payment
                        </Button>
                        <Button type="button" variant="ghost" icon={<RotateCcw />} size="sm" disabled={busy} onClick={() => openPayment("REFUND")}>
                          Record refund
                        </Button>
                      </div>
                    )}
                    {canBill && (editor === "pay" || editor === "refund") && (
                      <form
                        onSubmit={paymentForm.handleSubmit(onRecordPayment)}
                        noValidate
                        className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-surface-muted/40 p-3 sm:grid-cols-2"
                      >
                        <p className="text-sm font-medium sm:col-span-2">{refund ? "Refund details" : "Payment details"}</p>
                        <Controller
                          control={paymentForm.control}
                          name="method"
                          render={({ field, fieldState }) => (
                            <Select value={field.value} onValueChange={field.onChange}>
                              <FormField label="Method" error={fieldState.error?.message}>
                                <SelectTrigger ref={field.ref} onBlur={field.onBlur}>
                                  {PAYMENT_METHOD_LABEL[field.value as PaymentMethod]}
                                </SelectTrigger>
                              </FormField>
                              <SelectContent>
                                {Object.entries(PAYMENT_METHOD_LABEL)
                                  .filter(([method]) => !refund || method !== "CITY_LEDGER")
                                  .map(([value, label]) => (
                                    <SelectItem key={value} value={value}>{label}</SelectItem>
                                  ))}
                              </SelectContent>
                            </Select>
                          )}
                        />
                        <FormField label="Amount (৳)" error={paymentForm.formState.errors.amount?.message}>
                          <Input autoFocus inputMode="decimal" placeholder="0.00" {...paymentForm.register("amount")} />
                        </FormField>
                        <FormField label="Reference" optional error={paymentForm.formState.errors.reference?.message}>
                          <Input placeholder="bKash TrxID, card slip…" {...paymentForm.register("reference")} />
                        </FormField>
                        {paymentMethod === "CITY_LEDGER" && (
                          <Controller
                            control={paymentForm.control}
                            name="companyId"
                            render={({ field, fieldState }) => (
                              <FormField label="Company" error={fieldState.error?.message} className="sm:col-span-2" required>
                                <Combobox
                                  ref={field.ref}
                                  onBlur={field.onBlur}
                                  value={field.value}
                                  onChange={(value) => field.onChange(value ?? "")}
                                  options={companies.filter((company) => company.active).map((company) => ({
                                    value: company.id,
                                    label: company.name,
                                    description: `Owes ${formatMoney(company.balance)}`,
                                  }))}
                                  placeholder="Pick a company"
                                  searchPlaceholder="Search company accounts…"
                                  emptyText="No matching active company accounts."
                                  clearable={false}
                                  modal
                                />
                              </FormField>
                            )}
                          />
                        )}
                        {paymentForm.formState.errors.root?.message && (
                          <Alert variant="destructive" className="sm:col-span-2">{paymentForm.formState.errors.root.message}</Alert>
                        )}
                        <div className="flex flex-wrap items-center justify-end gap-2 sm:col-span-2">
                          {!refund && balance > 0 && (
                            <Button
                              type="button"
                              variant="link"
                              className="mr-auto px-0"
                              onClick={() => paymentForm.setValue("amount", folio.totals.balance, { shouldValidate: true })}
                            >
                              Use balance ({formatMoney(folio.totals.balance)})
                            </Button>
                          )}
                          <Button type="button" variant="ghost" disabled={savingEntry} onClick={() => setEditor(null)}>Cancel</Button>
                          <Button type="submit" loading={savingEntry} loadingText="Saving…">
                            {refund ? "Save refund" : "Save payment"}
                          </Button>
                        </div>
                      </form>
                    )}
                    {folio.payments.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No payments yet.</p>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Received</TableHead>
                            <TableHead>Method</TableHead>
                            <TableHead>Receipt / reference</TableHead>
                            <TableHead className="text-right">Amount</TableHead>
                            <TableHead className="w-0" />
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {payments.rows.map((payment) => (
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
                                    Refund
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
                                      label="Print receipt"
                                      icon={<Printer />}
                                      href={`/billing/receipts/${payment.id}`}
                                    />
                                  )}
                                  {canVoid && !payment.voided && (
                                    <IconButton
                                      label="Void payment"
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
                    {folio.payments.length > 0 && <TablePagination state={payments} meta={payments.meta} />}

                  </TabsContent>
                </Tabs>
              </>
            )}
          </DialogBody>

          <DialogFooter className="flex-wrap justify-between gap-2">
            {folio ? (
              <div className="min-w-0 flex-1 basis-full text-xs sm:basis-0">
                <p className="font-medium text-foreground">
                  {folio.invoice ? `Invoice ${folio.invoice.number}` : issueReady ? "Ready to invoice" : "Invoice pending"}
                </p>
                {!folio.invoice && !issueReady && <p className="mt-0.5 text-muted-foreground">{folio.invoiceBlockedReason}</p>}
              </div>
            ) : <span />}
            <div className="ml-auto flex flex-wrap gap-2">
              <DialogClose asChild>
                <Button type="button" variant="ghost" disabled={busy}>Close</Button>
              </DialogClose>
              {folio?.invoice && (
                <Button asChild variant="outline" icon={<FileText />}>
                  <Link href={`/billing/invoices/${folio.invoice.id}`}>View invoice</Link>
                </Button>
              )}
              {showIssue && (
                <Button
                  type="button"
                  icon={<FileText />}
                  disabled={!issueReady || busy}
                  onClick={() => setIssueOpen(true)}
                >
                  Issue invoice
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmModal
        open={issueOpen}
        onOpenChange={setIssueOpen}
        title="Issue the final invoice?"
        description={
          folio
            ? `Total ${formatMoney(folio.totals.total)}. Charges and the stay's dates will be locked; payments can still be recorded.`
            : undefined
        }
        confirmText="Issue invoice"
        loading={issueBusy}
        onConfirm={onIssueInvoice}
      />

      <Dialog open={voiding !== null} onOpenChange={(next) => !next && setVoiding(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Void entry</DialogTitle>
            <DialogDescription>
              {voiding?.label} stays on the folio as history but no longer counts. This can&rsquo;t be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <FormField label="Reason" required>
              <Textarea
                rows={3}
                placeholder="Posted to the wrong room"
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
              />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancel
              </Button>
            </DialogClose>
            <Button variant="destructive" disabled={!voidReason.trim()} loading={voidBusy} onClick={onVoid}>
              Void
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Percentage or fixed discount with a reason; the server caps it at the subtotal. */
function DiscountForm({ reservationId, onApplied, onClose }: {
  reservationId: string;
  onApplied: (folio: Folio) => Promise<void>;
  onClose: () => void;
}) {
  const [kind, setKind] = React.useState<"PERCENT" | "AMOUNT">("PERCENT");
  const [value, setValue] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const valid = MONEY.test(value) && Number(value) > 0 && reason.trim() !== "";

  async function apply() {
    setBusy(true);
    try {
      await onApplied(
        await api.post<Folio>(`/api/billing/reservations/${reservationId}/discounts`, { kind, value, reason }),
      );
      toast.success("Discount applied.");
      onClose();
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
        <span className="block text-sm font-medium text-foreground">Discount</span>
        <div
          role="radiogroup"
          aria-label="Discount type"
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
      <FormField label="Reason">
        <Input
          placeholder="Loyal guest, complaint, corporate rate…"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </FormField>
      <div className="flex gap-2">
        <Button variant="ghost" disabled={busy} onClick={onClose}>
          Cancel
        </Button>
        <Button icon={<BadgePercent />} disabled={!valid} loading={busy} loadingText="Applying…" onClick={apply}>
          Apply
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

function SummaryTile({ label, value, tone, primary }: {
  label: string;
  value: string;
  tone?: "due" | "owed" | "settled";
  primary?: boolean;
}) {
  return (
    <div className={cn("rounded-lg border border-border px-3 py-2", primary && "col-span-2 bg-surface-muted sm:col-span-1")}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={cn(
          "text-base font-semibold tabular-nums text-foreground",
          primary && "text-lg",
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
