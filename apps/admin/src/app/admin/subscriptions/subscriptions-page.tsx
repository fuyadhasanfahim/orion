"use client";

import { TablePagination, useClientPagination } from "@orion/ui/pagination";
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CreditCard, Pencil, Receipt } from "lucide-react";
import { Card } from "@orion/ui/card";
import { Badge, type BadgeProps } from "@orion/ui/badge";
import { Button } from "@orion/ui/button";
import { Input } from "@orion/ui/input";
import { FormField } from "@orion/ui/form-field";
import { DatePicker } from "@orion/ui/date-picker";
import { IconButton } from "@orion/ui/icon-button";
import { Skeleton } from "@orion/ui/skeleton";
import { PageError } from "@orion/ui/alert";
import { EmptyState } from "@orion/ui/empty-state";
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
import { formatMoney } from "@orion/shared/format-currency";
import { MONEY_METHODS, PAYMENT_METHOD_LABEL, type PaymentMethod } from "@orion/shared/billing";
import { PaymentRequests } from "./payment-requests";

type Plan = "TRIAL" | "STARTER" | "PROFESSIONAL" | "ENTERPRISE";
type Status = "TRIALING" | "ACTIVE" | "PAST_DUE" | "CANCELLED";

export interface Subscription {
  organizationId: string;
  name: string;
  city: string;
  owner: { name: string; email: string } | null;
  plan: Plan;
  status: Status;
  monthlyFee: string;
  currentPeriodEnd: string | null;
  rooms: number;
  lastPaymentAt: string | null;
}

export const SUBSCRIPTIONS_QUERY_KEY = ["platform", "subscriptions"] as const;
const PLAN_LABEL: Record<Plan, string> = {
  TRIAL: "Trial",
  STARTER: "Starter",
  PROFESSIONAL: "Professional",
  ENTERPRISE: "Enterprise",
};
const STATUS_LABEL: Record<Status, string> = {
  TRIALING: "Trial",
  ACTIVE: "Active",
  PAST_DUE: "Past due",
  CANCELLED: "Cancelled",
};
const STATUS_VARIANT: Record<Status, NonNullable<BadgeProps["variant"]>> = {
  TRIALING: "info",
  ACTIVE: "success",
  PAST_DUE: "destructive",
  CANCELLED: "neutral",
};
const MONEY = /^\d{1,8}(\.\d{1,2})?$/;
const dateOnly = (iso: string | null) => (iso ? iso.slice(0, 10) : "");

export function SubscriptionsPage() {
  const [editing, setEditing] = React.useState<Subscription | null>(null);
  const [paying, setPaying] = React.useState<Subscription | null>(null);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: SUBSCRIPTIONS_QUERY_KEY,
    queryFn: () => api.get<{ subscriptions: Subscription[] }>("/api/platform/subscriptions"),
  });
  const subs = data?.subscriptions ?? [];
  const table = useClientPagination(subs, "subscription");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Subscriptions</h1>
        <p className="text-sm text-muted-foreground">
          Each hotel&rsquo;s plan, fee and paid-through date. Recording a payment extends the subscription.
        </p>
      </div>
      <PaymentRequests />
      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : isError ? (
        <Card className="p-6">
          <PageError
            description="Couldn't load subscriptions."
            action={
              <Button variant="outline" onClick={() => refetch()}>
                Retry
              </Button>
            }
          />
        </Card>
      ) : subs.length === 0 ? (
        <Card className="p-6">
          <EmptyState icon={<CreditCard />} title="No hotels yet" description="Subscriptions appear once hotels exist." />
        </Card>
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Hotel</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Monthly fee</TableHead>
                <TableHead>Paid through</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {table.rows.map((s) => (
                <TableRow key={s.organizationId}>
                  <TableCell>
                    <p className="font-medium text-foreground">{s.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {s.city} · {s.rooms} rooms{s.owner ? ` · ${s.owner.name}` : ""}
                    </p>
                  </TableCell>
                  <TableCell>{PLAN_LABEL[s.plan]}</TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[s.status]} dot>
                      {STATUS_LABEL[s.status]}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(s.monthlyFee)}</TableCell>
                  <TableCell>{s.currentPeriodEnd ? new Date(s.currentPeriodEnd).toLocaleDateString() : "—"}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <IconButton label="Record payment" icon={<Receipt />} onClick={() => setPaying(s)} />
                      <IconButton label="Edit plan" icon={<Pencil />} onClick={() => setEditing(s)} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <TablePagination state={table} meta={table.meta} />
        </>
      )}
      <EditDialog sub={editing} onClose={() => setEditing(null)} />
      <PaymentDialog sub={paying} onClose={() => setPaying(null)} />
    </div>
  );
}

function EditDialog({ sub, onClose }: { sub: Subscription | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [plan, setPlan] = React.useState<Plan>("TRIAL");
  const [status, setStatus] = React.useState<Status>("TRIALING");
  const [fee, setFee] = React.useState("");
  const [periodEnd, setPeriodEnd] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  // Fill the form whenever a different hotel is opened.
  const [openedFor, setOpenedFor] = React.useState<string | null>(null);
  if (sub && sub.organizationId !== openedFor) {
    setOpenedFor(sub.organizationId);
    setPlan(sub.plan);
    setStatus(sub.status);
    setFee(String(Number(sub.monthlyFee)));
    setPeriodEnd(dateOnly(sub.currentPeriodEnd));
  }

  async function save() {
    if (!sub) return;
    if (!MONEY.test(fee)) return toast.error("Enter a monthly fee like 2500.");
    setBusy(true);
    try {
      await api.patch(`/api/platform/organizations/${sub.organizationId}/subscription`, {
        plan,
        subscriptionStatus: status,
        monthlyFee: fee,
        currentPeriodEnd: periodEnd || null,
      });
      toast.success("Subscription updated.");
      await queryClient.invalidateQueries({ queryKey: ["platform"] });
      setOpenedFor(null);
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't update the subscription.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={sub !== null}
      onOpenChange={(open) => {
        if (!open) {
          setOpenedFor(null);
          onClose();
        }
      }}
    >
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Edit subscription</DialogTitle>
          <DialogDescription>{sub?.name}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <FormField label="Plan">
            <Select value={plan} onValueChange={(v) => setPlan(v as Plan)}>
              <SelectTrigger>{PLAN_LABEL[plan]}</SelectTrigger>
              <SelectContent>
                {(Object.keys(PLAN_LABEL) as Plan[]).map((p) => (
                  <SelectItem key={p} value={p}>
                    {PLAN_LABEL[p]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField label="Status" description="Past due is also shown automatically once the paid-through date passes.">
            <Select value={status} onValueChange={(v) => setStatus(v as Status)}>
              <SelectTrigger>{STATUS_LABEL[status]}</SelectTrigger>
              <SelectContent>
                {(Object.keys(STATUS_LABEL) as Status[]).map((s) => (
                  <SelectItem key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField label="Monthly fee (৳)">
            <Input inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} />
          </FormField>
          <FormField label="Paid through">
            <DatePicker value={periodEnd} onChange={setPeriodEnd} />
          </FormField>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost">Cancel</Button>
          </DialogClose>
          <Button loading={busy} loadingText="Saving…" onClick={save}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PaymentDialog({ sub, onClose }: { sub: Subscription | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [months, setMonths] = React.useState("1");
  const [amount, setAmount] = React.useState("");
  const [method, setMethod] = React.useState<PaymentMethod>("BKASH");
  const [reference, setReference] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  async function save() {
    if (!sub) return;
    if (!MONEY.test(amount) || Number(amount) <= 0) return toast.error("Enter the amount received.");
    setBusy(true);
    try {
      const { periodEnd, warning } = await api.post<{ periodEnd: string; warning: string | null }>(
        `/api/platform/organizations/${sub.organizationId}/subscription/payments`,
        { amount, method, months: Number(months), reference: reference || undefined },
      );
      toast.success(`Payment recorded — paid through ${new Date(periodEnd).toLocaleDateString()}.`);
      if (warning) toast.warning(warning);
      await queryClient.invalidateQueries({ queryKey: ["platform"] });
      setAmount("");
      setReference("");
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't record the payment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={sub !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Record payment</DialogTitle>
          <DialogDescription>
            {sub?.name} · {sub ? formatMoney(sub.monthlyFee) : ""}/month
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Months">
              <Select
                value={months}
                onValueChange={(v) => {
                  setMonths(v);
                  if (sub && Number(sub.monthlyFee) > 0) setAmount((Number(sub.monthlyFee) * Number(v)).toFixed(2));
                }}
              >
                <SelectTrigger>{months}</SelectTrigger>
                <SelectContent>
                  {["1", "3", "6", "12"].map((m) => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Amount (৳)">
              <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </FormField>
          </div>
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
          <FormField label="Reference" optional>
            <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="TrxID, cheque no." />
          </FormField>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost">Cancel</Button>
          </DialogClose>
          <Button loading={busy} loadingText="Saving…" onClick={save}>
            Record
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
