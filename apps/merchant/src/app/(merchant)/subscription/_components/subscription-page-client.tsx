"use client";

import { TablePagination, useTablePagination, type PageMeta } from "@orion/ui/pagination";
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Check, Clock, Copy, CreditCard, Smartphone } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@orion/ui/card";
import { Badge, type BadgeProps } from "@orion/ui/badge";
import { Button } from "@orion/ui/button";
import { Combobox } from "@orion/ui/combobox";
import { Input } from "@orion/ui/input";
import { Textarea } from "@orion/ui/textarea";
import { FormField } from "@orion/ui/form-field";
import { Skeleton } from "@orion/ui/skeleton";
import { Alert, PageError } from "@orion/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@orion/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@orion/ui/table";
import { toast } from "@orion/ui/toast";
import { api, ApiError } from "@orion/shared/api/client";
import { formatMoney } from "@orion/shared/format-currency";
import { PAYMENT_METHOD_LABEL } from "@orion/shared/billing";
import { PLAN_LABEL, formatDay } from "@orion/shared/subscription";
import { cn } from "@orion/shared/utils";
import type { SubscriptionPlan, SubscriptionState } from "@orion/shared/subscription-types";

type PaidPlan = Exclude<SubscriptionPlan, "TRIAL">;
type PayMethod = "BKASH" | "NAGAD" | "ROCKET" | "BANK_TRANSFER";
type RequestStatus = "PENDING" | "APPROVED" | "REJECTED";

interface SubscriptionOverview {
  requestPagination?: PageMeta;
  paymentPagination?: PageMeta;
  pendingRequest?: SubscriptionOverview["requests"][number] | null;
  state: SubscriptionState;
  monthlyFee: string;
  usage: { rooms: number; staff: number };
  limits: { maxRooms: number | null; maxStaff: number | null };
  plans: {
    plan: PaidPlan;
    label: string;
    monthlyPrice: string;
    maxRooms: number | null;
    maxStaff: number | null;
    highlights: string[];
  }[];
  payTo: {
    bkashNumber: string | null;
    bkashAccountType: string;
    instructions: string | null;
    supportPhone: string | null;
    supportEmail: string | null;
  };
  requests: {
    id: string;
    plan: PaidPlan;
    months: number;
    amount: string;
    method: PayMethod;
    reference: string;
    senderNumber: string | null;
    status: RequestStatus;
    submittedBy: string;
    submittedAt: string;
    reviewNote: string | null;
  }[];
  payments: {
    id: string;
    amount: string;
    method: string;
    reference: string | null;
    months: number;
    periodStart: string;
    periodEnd: string;
    paidAt: string;
  }[];
}

const QUERY_KEY = ["subscription"] as const;
const MONTH_OPTIONS = [1, 3, 6, 12] as const;
const METHODS: PayMethod[] = ["BKASH", "NAGAD", "ROCKET", "BANK_TRANSFER"];
const REQUEST_VARIANT: Record<RequestStatus, NonNullable<BadgeProps["variant"]>> = {
  PENDING: "info",
  APPROVED: "success",
  REJECTED: "neutral",
};
const REQUEST_LABEL: Record<RequestStatus, string> = { PENDING: "Under review", APPROVED: "Confirmed", REJECTED: "Not confirmed" };

// Mirrors server lib/plans.ts: a year up front is billed as ten months.
const billedMonths = (months: number) => (months >= 12 ? months - 2 * Math.floor(months / 12) : months);
// The bKash app's wording for sending to each kind of account.
const BKASH_ACTION: Record<string, string> = { Personal: "Send Money", Agent: "Cash Out", Merchant: "Payment" };

export function SubscriptionPageClient({ canPay }: { canPay: boolean }) {
  const requests = useTablePagination("request");
  const payments = useTablePagination("payment");
  const query = new URLSearchParams({
    requestPage: String(requests.page),
    requestPageSize: String(requests.pageSize),
    paymentPage: String(payments.page),
    paymentPageSize: String(payments.pageSize),
  });
  const { data, isLoading, isError, refetch, isPlaceholderData } = useQuery({
    queryKey: [...QUERY_KEY, query.toString()],
    queryFn: () => api.get<SubscriptionOverview>(`/api/subscription?${query}`),
    placeholderData: (previous) => previous,
  });

  if (isLoading) return <Skeleton className="h-[32rem] w-full" />;
  if (isError || !data) {
    return (
      <Card className="p-6">
        <PageError
          description="Couldn't load your subscription."
          action={
            <Button variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          }
        />
      </Card>
    );
  }

  const pending = data.pendingRequest ?? data.requests.find((r) => r.status === "PENDING");
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Subscription</h1>
        <p className="text-sm text-muted-foreground">Your Orion plan, what it includes, and how to pay.</p>
      </div>

      <StatusCard data={data} />
      {pending && <PendingNotice request={pending} canPay={canPay} />}
      {canPay && !pending && <PayCard data={data} />}
      {!canPay && (
        <Alert variant="info" title="Only the owner or an admin can pay">
          Ask them to renew from this page.
        </Alert>
      )}
      <History data={data} requests={requests} payments={payments} busy={isPlaceholderData} />
    </div>
  );
}

function UsageBar({ label, used, max }: { label: string; used: number; max: number | null }) {
  const pct = max ? Math.min(100, Math.round((used / max) * 100)) : 0;
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium tabular-nums text-foreground">
          {used}
          {max !== null ? ` / ${max}` : " · unlimited"}
        </span>
      </div>
      {max !== null && (
        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            className={cn("h-full rounded-full", pct >= 100 ? "bg-destructive" : pct >= 80 ? "bg-warning" : "bg-accent")}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
    </div>
  );
}

function StatusCard({ data }: { data: SubscriptionOverview }) {
  // The layout's banner already explains any warning; this card is the facts.
  const s = data.state;
  const trial = s.plan === "TRIAL" || s.status === "TRIALING";
  const badge: { variant: NonNullable<BadgeProps["variant"]>; label: string } =
    s.access === "locked"
      ? { variant: "destructive", label: "Cancelled" }
      : s.access === "read_only"
        ? { variant: "destructive", label: "Read-only" }
        : s.phase === "grace"
          ? { variant: "warning", label: "Grace period" }
          : trial
            ? { variant: "info", label: "Trial" }
            : { variant: "success", label: "Active" };
  return (
    <Card>
      <CardContent className="grid gap-6 p-6 md:grid-cols-[1fr_1fr]">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <CreditCard className="size-5 text-accent" aria-hidden="true" />
            <p className="text-lg font-semibold text-foreground">{PLAN_LABEL[s.plan]}</p>
            <Badge variant={badge.variant} dot>
              {badge.label}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            {s.periodEnd ? (
              <>
                {trial ? "Trial ends" : s.daysLeft !== null && s.daysLeft < 0 ? "Ended" : "Paid through"}{" "}
                <span className="font-medium text-foreground">{formatDay(s.periodEnd)}</span>
                {s.daysLeft !== null && s.daysLeft >= 0 && ` · ${s.daysLeft} day${s.daysLeft === 1 ? "" : "s"} left`}
              </>
            ) : (
              "No end date set."
            )}
          </p>
          {!trial && Number(data.monthlyFee) > 0 && (
            <p className="text-sm text-muted-foreground">
              Monthly fee: <span className="font-medium text-foreground">{formatMoney(data.monthlyFee)}</span>
            </p>
          )}
        </div>
        <div className="space-y-4">
          <UsageBar label="Rooms" used={data.usage.rooms} max={data.limits.maxRooms} />
          <UsageBar label="Staff (incl. open invitations)" used={data.usage.staff} max={data.limits.maxStaff} />
        </div>
      </CardContent>
    </Card>
  );
}

function PendingNotice({ request, canPay }: { request: SubscriptionOverview["requests"][number]; canPay: boolean }) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = React.useState(false);
  async function withdraw() {
    setBusy(true);
    try {
      await api.delete(`/api/subscription/requests/${request.id}`);
      toast.success("Payment withdrawn. You can submit a corrected one.");
      await queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't withdraw the payment.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Alert variant="info" title="Your payment is being verified">
      <div className="space-y-2">
        <p>
          {formatMoney(request.amount)} by {PAYMENT_METHOD_LABEL[request.method]} · TrxID{" "}
          <span className="font-mono font-medium">{request.reference}</span> · {PLAN_LABEL[request.plan]},{" "}
          {request.months} month{request.months === 1 ? "" : "s"}. Orion checks it against the statement — usually
          within a few hours. You&rsquo;ll get an email once it&rsquo;s confirmed.
        </p>
        {canPay && (
          <Button size="sm" variant="outline" loading={busy} loadingText="Withdrawing…" onClick={withdraw}>
            Withdraw and correct
          </Button>
        )}
      </div>
    </Alert>
  );
}

function PayCard({ data }: { data: SubscriptionOverview }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const current = data.state.plan === "TRIAL" ? "PROFESSIONAL" : data.state.plan;
  const [plan, setPlan] = React.useState<PaidPlan>(current);
  const [months, setMonths] = React.useState<number>(1);
  const [method, setMethod] = React.useState<PayMethod>("BKASH");
  const [reference, setReference] = React.useState("");
  const [sender, setSender] = React.useState("");
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const selected = data.plans.find((p) => p.plan === plan) ?? data.plans[0]!;
  const total = Number(selected.monthlyPrice) * billedMonths(months);
  const tooSmall =
    (selected.maxRooms !== null && data.usage.rooms > selected.maxRooms) ||
    (selected.maxStaff !== null && data.usage.staff > selected.maxStaff);
  const payTo = data.payTo;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (reference.trim().length < 4) return toast.error("Enter the transaction ID from your payment SMS.");
    setBusy(true);
    try {
      await api.post("/api/subscription/requests", {
        plan,
        months,
        method,
        amount: total.toFixed(2),
        reference,
        senderNumber: sender || undefined,
        note: note || undefined,
      });
      toast.success("Thanks! We'll confirm your payment shortly.");
      setReference("");
      setSender("");
      setNote("");
      await queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't submit the payment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Renew or change plan</CardTitle>
        <CardDescription>Pick a plan and how long to pay for, send the money, then enter the transaction ID.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-3 md:grid-cols-3">
          {data.plans.map((p) => {
            const active = p.plan === plan;
            return (
              <article
                key={p.plan}
                className={cn("rounded-lg border p-4", active ? "border-accent bg-accent/5" : "border-border")}
              >
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-foreground">{p.label}</p>
                  {data.state.plan === p.plan && <Badge variant="outline">Current</Badge>}
                </div>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                  {formatMoney(p.monthlyPrice).replace(".00", "")}
                  <span className="text-sm font-normal text-muted-foreground"> /month</span>
                </p>
                <ul className="mt-3 space-y-1.5 text-sm text-muted-foreground">
                  {p.highlights.map((h) => (
                    <li key={h} className="flex gap-2">
                      <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
                      {h}
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
        <FormField label="Subscription plan" className="max-w-xs" required>
          <Combobox
            value={plan}
            onChange={(value) => {
              const option = data.plans.find((entry) => entry.plan === value);
              if (option) setPlan(option.plan);
            }}
            options={data.plans.map((entry) => ({
              value: entry.plan,
              label: entry.label,
              description: `${formatMoney(entry.monthlyPrice)} / month`,
            }))}
            searchPlaceholder="Search subscription plans…"
            clearable={false}
          />
        </FormField>
        {tooSmall && (
          <Alert variant="warning" title="This plan is smaller than what you use now">
            You have {data.usage.rooms} rooms and {data.usage.staff} staff. You can keep them all, but you won&rsquo;t be
            able to add more until you&rsquo;re within the plan.
          </Alert>
        )}

        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="How long">
          {MONTH_OPTIONS.map((m) => (
            <Button
              key={m}
              type="button"
              role="radio"
              aria-checked={months === m}
              variant={months === m ? "default" : "outline"}
              size="sm"
              onClick={() => setMonths(m)}
            >
              {m === 12 ? "1 year · 2 months free" : `${m} month${m === 1 ? "" : "s"}`}
            </Button>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-3 rounded-lg border border-border bg-surface-muted p-4 text-sm">
            <p className="flex items-center gap-2 font-medium text-foreground">
              <Smartphone className="size-4 text-accent" aria-hidden="true" /> How to pay
            </p>
            <p className="text-2xl font-semibold tabular-nums text-foreground">{formatMoney(total.toFixed(2))}</p>
            {payTo.bkashNumber ? (
              <ol className="list-decimal space-y-1.5 pl-5 text-muted-foreground">
                <li>
                  Open the bKash app and choose{" "}
                  <span className="font-medium text-foreground">
                    {BKASH_ACTION[payTo.bkashAccountType] ?? "Send Money"}
                  </span>
                  .
                </li>
                <li>
                  Send <span className="font-medium text-foreground">{formatMoney(total.toFixed(2))}</span> to{" "}
                  <CopyNumber value={payTo.bkashNumber} /> ({payTo.bkashAccountType}).
                </li>
                <li>Copy the transaction ID (TrxID) from the confirmation SMS.</li>
                <li>Enter it here and submit — we confirm it, usually within a few hours.</li>
              </ol>
            ) : (
              <p className="text-muted-foreground">
                Orion hasn&rsquo;t published a payment number yet.
                {payTo.supportPhone ? ` Call ${payTo.supportPhone} to pay.` : " Contact Orion support to pay."}
              </p>
            )}
            {payTo.instructions && <p className="whitespace-pre-line text-muted-foreground">{payTo.instructions}</p>}
            {(payTo.supportPhone || payTo.supportEmail) && (
              <p className="text-xs text-muted-foreground">
                Questions? {[payTo.supportPhone, payTo.supportEmail].filter(Boolean).join(" · ")}
              </p>
            )}
          </div>

          <form onSubmit={submit} className="space-y-4" noValidate>
            <FormField label="Paid with">
              <Select value={method} onValueChange={(v) => setMethod(v as PayMethod)}>
                <SelectTrigger>{PAYMENT_METHOD_LABEL[method]}</SelectTrigger>
                <SelectContent>
                  {METHODS.map((m) => (
                    <SelectItem key={m} value={m}>
                      {PAYMENT_METHOD_LABEL[m]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Transaction ID (TrxID)" required description="10 letters and digits, from the bKash SMS.">
              <Input
                value={reference}
                onChange={(e) => setReference(e.target.value.toUpperCase())}
                placeholder="9A7B6C5D4E"
                autoComplete="off"
                className="font-mono uppercase"
                maxLength={40}
              />
            </FormField>
            <FormField label="Sent from (number)" optional>
              <Input value={sender} onChange={(e) => setSender(e.target.value)} placeholder="01XXXXXXXXX" inputMode="tel" maxLength={20} />
            </FormField>
            <FormField label="Note" optional>
              <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} />
            </FormField>
            <Button type="submit" fullWidth loading={busy} loadingText="Submitting…">
              I&rsquo;ve paid {formatMoney(total.toFixed(2))} — submit for confirmation
            </Button>
          </form>
        </div>
      </CardContent>
    </Card>
  );
}

function CopyNumber({ value }: { value: string }) {
  const [copied, setCopied] = React.useState(false);
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1 font-mono font-medium text-foreground underline-offset-2 hover:underline"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          /* clipboard blocked — the number is visible anyway */
        }
      }}
      aria-label={`Copy ${value}`}
    >
      {value}
      {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
    </button>
  );
}

function History({ data, requests, payments, busy }: {
  data: SubscriptionOverview;
  requests: ReturnType<typeof useTablePagination>;
  payments: ReturnType<typeof useTablePagination>;
  busy: boolean;
}) {
  if (data.requests.length === 0 && data.payments.length === 0) return null;
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Submitted payments</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {data.requests.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-muted-foreground">None yet.</p>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Submitted</TableHead>
                    <TableHead>TrxID</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.requests.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>
                        <p>{formatDay(r.submittedAt)}</p>
                        <p className="text-xs text-muted-foreground">
                          {PLAN_LABEL[r.plan]} · {r.months} mo
                        </p>
                      </TableCell>
                      <TableCell className="font-mono text-xs">{r.reference}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatMoney(r.amount)}</TableCell>
                      <TableCell>
                        <Badge variant={REQUEST_VARIANT[r.status]} dot>
                          {r.status === "PENDING" && <Clock className="size-3" aria-hidden="true" />}
                          {REQUEST_LABEL[r.status]}
                        </Badge>
                        {r.reviewNote && <p className="mt-1 text-xs text-muted-foreground">{r.reviewNote}</p>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <TablePagination state={requests} meta={data.requestPagination} busy={busy} />
            </>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Payments received</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {data.payments.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-muted-foreground">None yet.</p>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Paid</TableHead>
                    <TableHead>Period</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.payments.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>
                        <p>{formatDay(p.paidAt)}</p>
                        <p className="text-xs text-muted-foreground">
                          {PAYMENT_METHOD_LABEL[p.method as PayMethod] ?? p.method}
                          {p.reference ? ` · ${p.reference}` : ""}
                        </p>
                      </TableCell>
                      <TableCell className="text-sm">
                        {formatDay(p.periodStart)} – {formatDay(p.periodEnd)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatMoney(p.amount)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <TablePagination state={payments} meta={data.paymentPagination} busy={busy} />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
