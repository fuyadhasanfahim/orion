"use client";

import { TablePagination, paginationQuery, useTablePagination, type PageMeta } from "@orion/ui/pagination";
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Inbox, TriangleAlert, X } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@orion/ui/card";
import { Badge, type BadgeProps } from "@orion/ui/badge";
import { Button } from "@orion/ui/button";
import { Input } from "@orion/ui/input";
import { Textarea } from "@orion/ui/textarea";
import { FormField } from "@orion/ui/form-field";
import { Skeleton } from "@orion/ui/skeleton";
import { EmptyState } from "@orion/ui/empty-state";
import { Tabs, TabsList, TabsTrigger } from "@orion/ui/tabs";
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
import { PAYMENT_METHOD_LABEL, type PaymentMethod } from "@orion/shared/billing";
import { PLAN_LABEL, formatDay } from "@orion/shared/subscription";
import type { SubscriptionPlan } from "@orion/shared/subscription-types";

type Status = "PENDING" | "APPROVED" | "REJECTED";

interface PaymentRequest {
  id: string;
  plan: SubscriptionPlan;
  months: number;
  amount: string;
  expectedAmount: string;
  amountMatches: boolean;
  method: PaymentMethod;
  reference: string;
  senderNumber: string | null;
  note: string | null;
  status: Status;
  submittedBy: string;
  submittedAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
  reviewNote: string | null;
  organization: { id: string; name: string; plan: SubscriptionPlan; currentPeriodEnd: string | null };
}

const STATUS_VARIANT: Record<Status, NonNullable<BadgeProps["variant"]>> = {
  PENDING: "info",
  APPROVED: "success",
  REJECTED: "neutral",
};
const STATUS_LABEL: Record<Status, string> = { PENDING: "Pending", APPROVED: "Approved", REJECTED: "Rejected" };
const MONEY = /^\d{1,8}(\.\d{1,2})?$/;

// Hotels' "I paid" claims. Check each against the bKash statement (TrxID,
// amount, sender), then approve — which extends the subscription — or reject
// with a reason the hotel sees.
export function PaymentRequests() {
  const table = useTablePagination("request");
  const { page, pageSize, params, setFilters } = table;
  const tab = params.get("requestStatus") === "all" ? "ALL" : "PENDING";
  const [approving, setApproving] = React.useState<PaymentRequest | null>(null);
  const [rejecting, setRejecting] = React.useState<PaymentRequest | null>(null);
  const { data, isLoading, isPlaceholderData } = useQuery({
    queryKey: ["platform", "payment-requests", tab, page, pageSize],
    queryFn: () => {
      const query = paginationQuery(page, pageSize);
      if (tab === "PENDING") query.set("status", "PENDING");
      return api.get<{ requests: PaymentRequest[]; pagination: PageMeta; pendingCount: number }>(
        `/api/platform/payment-requests?${query}`,
      );
    },
    placeholderData: (previous) => previous,
    refetchInterval: 60_000,
  });
  const requests = data?.requests ?? [];
  const pendingCount = data?.pendingCount ?? 0;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2">
            Payments to verify
            {pendingCount > 0 && <Badge variant="info">{pendingCount}</Badge>}
          </CardTitle>
          <CardDescription>
            Match the TrxID, amount and sender against your bKash statement before approving.
          </CardDescription>
        </div>
        <Tabs value={tab} onValueChange={(value) => setFilters({ requestStatus: value === "ALL" ? "all" : null })}>
          <TabsList>
            <TabsTrigger value="PENDING">Pending</TabsTrigger>
            <TabsTrigger value="ALL">All</TabsTrigger>
          </TabsList>
        </Tabs>
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
          <Skeleton className="m-6 h-24" />
        ) : requests.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Inbox />}
              title={tab === "PENDING" ? "Nothing to verify" : "No payments submitted yet"}
              description="Hotels submit their bKash transaction ID from their Subscription page."
            />
          </div>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Hotel</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>TrxID</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {requests.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <p className="font-medium text-foreground">{r.organization.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {r.submittedBy} · {new Date(r.submittedAt).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })}
                      </p>
                    </TableCell>
                    <TableCell>
                      {PLAN_LABEL[r.plan]}
                      <p className="text-xs text-muted-foreground">
                        {r.months} month{r.months === 1 ? "" : "s"}
                      </p>
                    </TableCell>
                    <TableCell>
                      <p className="font-mono text-sm">{r.reference}</p>
                      <p className="text-xs text-muted-foreground">
                        {PAYMENT_METHOD_LABEL[r.method]}
                        {r.senderNumber ? ` · from ${r.senderNumber}` : ""}
                      </p>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatMoney(r.amount)}
                      {!r.amountMatches && (
                        <p className="flex items-center justify-end gap-1 text-xs text-warning">
                          <TriangleAlert className="size-3" aria-hidden="true" />
                          expected {formatMoney(r.expectedAmount)}
                        </p>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={STATUS_VARIANT[r.status]} dot>
                        {STATUS_LABEL[r.status]}
                      </Badge>
                      {r.reviewNote && <p className="mt-1 max-w-48 text-xs text-muted-foreground">{r.reviewNote}</p>}
                    </TableCell>
                    <TableCell>
                      {r.status === "PENDING" && (
                        <div className="flex justify-end gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => setRejecting(r)}>
                            <X /> Reject
                          </Button>
                          <Button size="sm" onClick={() => setApproving(r)}>
                            <Check /> Approve
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <TablePagination state={table} meta={data?.pagination} busy={isPlaceholderData} />
          </>
        )}
      </CardContent>
      <ApproveDialog request={approving} onClose={() => setApproving(null)} />
      <RejectDialog request={rejecting} onClose={() => setRejecting(null)} />
    </Card>
  );
}

function ApproveDialog({ request, onClose }: { request: PaymentRequest | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [amount, setAmount] = React.useState("");
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [openedFor, setOpenedFor] = React.useState<string | null>(null);
  if (request && request.id !== openedFor) {
    setOpenedFor(request.id);
    setAmount(String(Number(request.amount)));
    setNote("");
  }

  async function approve() {
    if (!request) return;
    if (!MONEY.test(amount) || Number(amount) <= 0) return toast.error("Enter the amount you received.");
    setBusy(true);
    try {
      const { periodEnd } = await api.post<{ periodEnd: string }>(
        `/api/platform/payment-requests/${request.id}/approve`,
        { amount, note: note || undefined },
      );
      toast.success(`Approved — ${request.organization.name} is active until ${formatDay(periodEnd)}.`);
      await queryClient.invalidateQueries({ queryKey: ["platform"] });
      setOpenedFor(null);
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't approve the payment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={request !== null} onOpenChange={(open) => !open && (setOpenedFor(null), onClose())}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Approve payment</DialogTitle>
          <DialogDescription>
            {request?.organization.name} · {request ? PLAN_LABEL[request.plan] : ""}, {request?.months} month(s) · TrxID{" "}
            {request?.reference}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <FormField
            label="Amount received (৳)"
            description={request && !request.amountMatches ? `Expected ${formatMoney(request.expectedAmount)} for this plan.` : undefined}
          >
            <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </FormField>
          <FormField label="Note" optional>
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
          </FormField>
          <p className="text-xs text-muted-foreground">
            The hotel moves to {request ? PLAN_LABEL[request.plan] : ""} and its subscription is extended by{" "}
            {request?.months} month(s). The owner gets a confirmation email.
          </p>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost">Cancel</Button>
          </DialogClose>
          <Button loading={busy} loadingText="Approving…" onClick={approve}>
            Approve
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RejectDialog({ request, onClose }: { request: PaymentRequest | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  async function reject() {
    if (!request) return;
    if (reason.trim().length < 3) return toast.error("Tell the hotel why.");
    setBusy(true);
    try {
      await api.post(`/api/platform/payment-requests/${request.id}/reject`, { reason });
      toast.success("Rejected — the hotel was told why.");
      await queryClient.invalidateQueries({ queryKey: ["platform"] });
      setReason("");
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't reject the payment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={request !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Reject payment</DialogTitle>
          <DialogDescription>
            {request?.organization.name} · TrxID {request?.reference}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <FormField label="Reason (sent to the hotel)" required>
            <Textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="No transaction with this ID on our statement."
              maxLength={500}
            />
          </FormField>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost">Cancel</Button>
          </DialogClose>
          <Button variant="destructive" loading={busy} loadingText="Rejecting…" onClick={reject}>
            Reject
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
