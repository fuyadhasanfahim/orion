"use client";

import { TablePagination, paginationQuery, useTablePagination, type PageMeta, useClientPagination } from "@orion/ui/pagination";
import * as React from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Eye, Pencil, Plus, Receipt, Ban } from "lucide-react";
import { Button } from "@orion/ui/button";
import { Card } from "@orion/ui/card";
import { Badge } from "@orion/ui/badge";
import { Input } from "@orion/ui/input";
import { Textarea } from "@orion/ui/textarea";
import { FormField } from "@orion/ui/form-field";
import { Switch } from "@orion/ui/switch";
import { Skeleton } from "@orion/ui/skeleton";
import { PageError } from "@orion/ui/alert";
import { EmptyState } from "@orion/ui/empty-state";
import { IconButton } from "@orion/ui/icon-button";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@orion/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@orion/ui/table";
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
import { toast } from "@orion/ui/toast";
import { api, ApiError } from "@orion/shared/api/client";
import { cn } from "@orion/shared/utils";
import { formatMoney } from "@orion/shared/format-currency";
import { formatDateTime } from "@orion/shared/format-date";
import {
  COMPANIES_QUERY_KEY,
  MONEY_METHODS,
  PAYMENT_METHOD_LABEL,
  type Company,
  type PaymentMethod,
  type VoidInfo,
} from "@orion/shared/billing";
import { STATS_QUERY_KEY } from "@/app/(merchant)/_components/page-stats";

interface LedgerEntry {
  id: string;
  kind: "CHARGE" | "PAYMENT";
  at: string;
  description: string;
  reservationId: string | null;
  receiptNumber: string | null;
  method: PaymentMethod | null;
  reference: string | null;
  amount: string;
  by: string;
  voided: VoidInfo | null;
  balance: string;
}

const MONEY = /^\d{1,10}(\.\d{1,2})?$/;

/** Companies billed on account (city ledger): balances, statements, payments. */
export function CompaniesPanel({ canBill, canVoid }: { canBill: boolean; canVoid: boolean }) {
  const [form, setForm] = React.useState<{ open: boolean; company: Company | null }>({ open: false, company: null });
  const [statementId, setStatementId] = React.useState<string | null>(null);
  const pagination = useTablePagination("company");
  const { page, pageSize } = pagination;
  const { data, isLoading, isError, refetch, isPlaceholderData } = useQuery({
    queryKey: [...COMPANIES_QUERY_KEY, { page, pageSize }],
    queryFn: () => api.get<{ companies: Company[]; pagination: PageMeta }>(`/api/companies?${paginationQuery(page, pageSize)}`),
    placeholderData: (previous) => previous,
  });
  const companies = data?.companies ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Bill a stay to a company: on the folio, record a payment with method <strong>Company account</strong>. The
          balance moves here, and the company settles it later.
        </p>
        {canBill && (
          <Button icon={<Plus />} onClick={() => setForm({ open: true, company: null })}>
            Add Company
          </Button>
        )}
      </div>

      {isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : isError ? (
        <Card className="p-6">
          <PageError
            description="Couldn't load companies."
            action={
              <Button variant="outline" onClick={() => refetch()}>
                Retry
              </Button>
            }
          />
        </Card>
      ) : companies.length === 0 ? (
        <Card className="p-6">
          <EmptyState icon={<Building2 />} title="No company accounts" description="Add a company you bill on account." />
        </Card>
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Company</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead className="text-right">Credit limit</TableHead>
                <TableHead className="text-right">Owes</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {companies.map((c) => {
                const over = c.creditLimit !== null && Number(c.balance) > Number(c.creditLimit) * 0.9;
                return (
                  <TableRow key={c.id} className={cn(!c.active && "opacity-60")}>
                    <TableCell className="font-medium">
                      {c.name}
                      {!c.active && (
                        <Badge variant="neutral" className="ml-2">
                          Closed
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {[c.contactName, c.phone].filter(Boolean).join(" · ") || "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {c.creditLimit ? formatMoney(c.creditLimit) : "No limit"}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right font-semibold tabular-nums",
                        Number(c.balance) > 0 ? (over ? "text-destructive" : "text-foreground") : "text-success",
                      )}
                    >
                      {formatMoney(c.balance)}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-1">
                        <IconButton label="Statement" icon={<Eye />} onClick={() => setStatementId(c.id)} />
                        {canBill && (
                          <IconButton label="Edit" icon={<Pencil />} onClick={() => setForm({ open: true, company: c })} />
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <TablePagination state={pagination} meta={data?.pagination} busy={isPlaceholderData} />
        </>
      )}

      <CompanyFormDialog
        open={form.open}
        company={form.company}
        onOpenChange={(open) => setForm((prev) => ({ ...prev, open }))}
      />
      <StatementDialog
        companyId={statementId}
        onOpenChange={(open) => !open && setStatementId(null)}
        canBill={canBill}
        canVoid={canVoid}
      />
    </div>
  );
}

const companySchema = z.object({
  name: z.string().trim().min(1, "Enter the company name").max(200),
  contactName: z.string().trim().max(200),
  phone: z.string().trim().max(30),
  email: z.union([z.literal(""), z.string().trim().email("Enter a valid email")]),
  address: z.string().trim().max(500),
  creditLimit: z.union([z.literal(""), z.string().trim().regex(MONEY, "Enter an amount like 50000")]),
  active: z.boolean(),
});
type CompanyValues = z.infer<typeof companySchema>;
const EMPTY: CompanyValues = {
  name: "",
  contactName: "",
  phone: "",
  email: "",
  address: "",
  creditLimit: "",
  active: true,
};

function CompanyFormDialog({
  open,
  onOpenChange,
  company,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  company: Company | null;
}) {
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<CompanyValues>({ resolver: zodResolver(companySchema), defaultValues: EMPTY });
  const active = useWatch({ control, name: "active" });

  React.useEffect(() => {
    if (!open) return;
    reset(
      company
        ? {
            name: company.name,
            contactName: company.contactName ?? "",
            phone: company.phone ?? "",
            email: company.email ?? "",
            address: company.address ?? "",
            creditLimit: company.creditLimit ? String(Number(company.creditLimit)) : "",
            active: company.active,
          }
        : EMPTY,
    );
  }, [open, company, reset]);

  async function onSubmit(values: CompanyValues) {
    try {
      if (company) await api.patch(`/api/companies/${company.id}`, values);
      else await api.post("/api/companies", values);
      toast.success(company ? "Company updated." : "Company account opened.");
      onOpenChange(false);
      await queryClient.invalidateQueries({ queryKey: COMPANIES_QUERY_KEY });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't save the company.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{company ? "Edit company" : "Add company"}</DialogTitle>
          <DialogDescription>A company the hotel bills on account.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <DialogBody className="space-y-4">
            <FormField label="Company name" error={errors.name?.message} required>
              <Input autoFocus {...register("name")} />
            </FormField>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Contact person" optional>
                <Input {...register("contactName")} />
              </FormField>
              <FormField label="Phone" optional>
                <Input {...register("phone")} />
              </FormField>
              <FormField label="Email" error={errors.email?.message} optional>
                <Input type="email" {...register("email")} />
              </FormField>
              <FormField label="Credit limit (৳)" error={errors.creditLimit?.message} optional>
                <Input inputMode="decimal" placeholder="No limit" {...register("creditLimit")} />
              </FormField>
            </div>
            <FormField label="Billing address" optional>
              <Textarea rows={2} {...register("address")} />
            </FormField>
            {company && (
              <label className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5 text-sm">
                <span>
                  <span className="font-medium text-foreground">Account open</span>
                  <span className="block text-xs text-muted-foreground">A closed account takes no new charges.</span>
                </span>
                <Switch checked={active} onCheckedChange={(v) => setValue("active", v, { shouldDirty: true })} />
              </label>
            )}
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" loading={isSubmitting} loadingText="Saving…">
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function StatementDialog({
  companyId,
  onOpenChange,
  canBill,
  canVoid,
}: {
  companyId: string | null;
  onOpenChange: (open: boolean) => void;
  canBill: boolean;
  canVoid: boolean;
}) {
  const queryClient = useQueryClient();
  const key = [...COMPANIES_QUERY_KEY, companyId] as const;
  const { data, isLoading } = useQuery({
    queryKey: key,
    queryFn: () => api.get<{ company: Company; entries: LedgerEntry[] }>(`/api/companies/${companyId}`),
    enabled: companyId !== null,
  });
  const [method, setMethod] = React.useState<PaymentMethod>("BANK_TRANSFER");
  const [amount, setAmount] = React.useState("");
  const [reference, setReference] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  async function after(next: { company: Company; entries: LedgerEntry[] }) {
    queryClient.setQueryData(key, next);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: COMPANIES_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: STATS_QUERY_KEY }),
    ]);
  }

  async function receive() {
    if (!MONEY.test(amount) || Number(amount) <= 0) {
      toast.error("Enter an amount like 25000 or 25000.50.");
      return;
    }
    setBusy(true);
    try {
      await after(
        await api.post(`/api/companies/${companyId}/payments`, {
          method,
          amount,
          reference: reference || undefined,
        }),
      );
      toast.success("Payment recorded.");
      setAmount("");
      setReference("");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't record the payment.");
    } finally {
      setBusy(false);
    }
  }

  async function voidPayment(entry: LedgerEntry) {
    const reason = window.prompt(`Why void the ${formatMoney(entry.amount)} payment?`)?.trim();
    if (!reason) return;
    try {
      await after(await api.post(`/api/companies/${companyId}/payments/${entry.id}/void`, { reason }));
      toast.success("Payment voided.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't void the payment.");
    }
  }

  const table = useClientPagination(data?.entries ?? [], "ledger");
  const company = data?.company;
  return (
    <Dialog open={companyId !== null} onOpenChange={onOpenChange}>
      <DialogContent size="xl">
        <DialogHeader>
          <DialogTitle>{company ? `${company.name} — statement` : "Statement"}</DialogTitle>
          <DialogDescription>
            {company
              ? `Charged ${formatMoney(company.charged)} · paid ${formatMoney(company.paid)} · owes ${formatMoney(company.balance)}${company.creditLimit ? ` of a ${formatMoney(company.creditLimit)} limit` : ""}`
              : "Loading…"}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {canBill && company && (
            <div className="grid grid-cols-1 gap-3 rounded-lg border border-border p-3 sm:grid-cols-[10rem_9rem_1fr_auto] sm:items-end">
              <FormField label="Method">
                <Select value={method} onValueChange={(v) => setMethod(v as PaymentMethod)}>
                  <SelectTrigger>{PAYMENT_METHOD_LABEL[method]}</SelectTrigger>
                  <SelectContent>
                    {MONEY_METHODS.map((m) => (
                      <SelectItem key={m} value={m}>
                        {PAYMENT_METHOD_LABEL[m]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label="Amount (৳)">
                <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </FormField>
              <FormField label="Reference" optional>
                <Input
                  placeholder="Cheque no., transfer ref…"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                />
              </FormField>
              <Button icon={<Receipt />} loading={busy} onClick={receive}>
                Receive payment
              </Button>
            </div>
          )}
          {isLoading || !data ? (
            <Skeleton className="h-32 w-full" />
          ) : data.entries.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Nothing charged to this account yet.</p>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Details</TableHead>
                    <TableHead className="text-right">Charged</TableHead>
                    <TableHead className="text-right">Paid</TableHead>
                    <TableHead className="text-right">Balance</TableHead>
                    {canVoid && <TableHead className="w-0" />}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {table.rows.map((e) => (
                    <TableRow key={e.id} className={cn(e.voided && "opacity-60")}>
                      <TableCell className="whitespace-nowrap text-xs">{formatDateTime(e.at)}</TableCell>
                      <TableCell>
                        <span className={cn(e.voided && "line-through")}>{e.description}</span>
                        <p className="text-xs text-muted-foreground">
                          {e.kind === "PAYMENT" && e.method ? `${PAYMENT_METHOD_LABEL[e.method]} · ` : ""}
                          {e.receiptNumber ? `${e.receiptNumber} · ` : ""}
                          {e.reference ? `${e.reference} · ` : ""}
                          by {e.by}
                        </p>
                        {e.voided && (
                          <p className="text-xs text-destructive">
                            Voided by {e.voided.by} · {e.voided.reason}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {e.kind === "CHARGE" ? formatMoney(e.amount) : ""}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-success">
                        {e.kind === "PAYMENT" ? formatMoney(e.amount) : ""}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">{formatMoney(e.balance)}</TableCell>
                      {canVoid && (
                        <TableCell>
                          {e.kind === "PAYMENT" && !e.voided && (
                            <IconButton label="Void payment" icon={<Ban />} onClick={() => voidPayment(e)} />
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <TablePagination state={table} meta={table.meta} />
            </>
          )}
          <p className="text-xs text-muted-foreground">
            A charge is voided from the guest&rsquo;s folio (the company-account payment), which reopens that folio.
          </p>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Close
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
