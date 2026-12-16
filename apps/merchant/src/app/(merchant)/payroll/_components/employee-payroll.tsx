"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { PageError } from "@orion/ui/alert";
import { Badge } from "@orion/ui/badge";
import { Button } from "@orion/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@orion/ui/card";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orion/ui/dialog";
import { FormField } from "@orion/ui/form-field";
import { Input } from "@orion/ui/input";
import { Skeleton } from "@orion/ui/skeleton";
import { formatMonthLabel } from "@orion/ui/month-picker";
import { toast } from "@orion/ui/toast";
import { api, ApiError } from "@orion/shared/api/client";
import { formatMoney } from "@orion/shared/format-currency";
import { MARKET_TIMEZONE } from "@orion/shared/market";

const MONEY = /^\d{1,10}(\.\d{1,2})?$/;
const AMOUNT_FIELDS = [
  { name: "baseSalary", label: "Monthly base salary" },
  { name: "allowances", label: "Total allowances" },
  { name: "deductions", label: "Total deductions" },
] as const;

function toPaisa(value: string) {
  if (!MONEY.test(value)) return null;
  const [taka, paisa = ""] = value.split(".");
  return Number(taka) * 100 + Number(paisa.padEnd(2, "0"));
}

function previewNetPay(base: string, allowances: string, deductions: string) {
  const basePaisa = toPaisa(base.trim());
  const allowancePaisa = toPaisa(allowances.trim() || "0");
  const deductionPaisa = toPaisa(deductions.trim() || "0");
  if (basePaisa === null || allowancePaisa === null || deductionPaisa === null) return null;
  return basePaisa + allowancePaisa - deductionPaisa;
}

const money = z.string().trim().regex(MONEY, "Enter an amount with up to two decimal places.");
const optionalAmount = z.string().trim().transform((value) => value || "0").pipe(money);

const formSchema = z.object({
  baseSalary: money,
  allowances: optionalAmount,
  deductions: optionalAmount,
}).refine(({ baseSalary, allowances, deductions }) => (previewNetPay(baseSalary, allowances, deductions) ?? 0) >= 0, {
  path: ["deductions"],
  message: "Deductions cannot exceed salary plus allowances.",
});

type Amounts = z.infer<typeof formSchema>;
type PayBreakdown = Amounts & { grossPay: string; netPay: string };
type PayrollAction = "review" | "reopen" | "approve" | "pay";
const PAYROLL_STATUS = {
  DRAFT: { label: "Draft", variant: "warning" },
  REVIEWED: { label: "Reviewed", variant: "info" },
  APPROVED: { label: "Approved", variant: "success" },
  PAID: { label: "Paid", variant: "success" },
} as const;
const ACTION_MESSAGE: Record<PayrollAction, string> = {
  review: "Payroll marked as reviewed.",
  reopen: "Payroll returned to draft.",
  approve: "Payroll approved.",
  pay: "Payroll marked as paid.",
};
export type PayrollStatus = keyof typeof PAYROLL_STATUS;
export type PayrollDialogMode = "pay" | "view" | "edit";
export type PayrollPermissions = { canManage: boolean; canApprove: boolean; canPay: boolean };

const DIALOG_TITLE: Record<PayrollDialogMode, string> = {
  pay: "Pay employee",
  view: "View payroll",
  edit: "Edit payroll",
};

interface Payslip extends PayBreakdown {
  month: string;
  hotelName: string;
  employeeName: string;
  department: string | null;
  designation: string | null;
  status: PayrollStatus;
  revision: number;
  reviewedAt: string | null;
  approvedAt: string | null;
  paidAt: string | null;
  paymentReference: string | null;
}
interface PayrollResponse {
  employee: { id: string; name: string; department: string | null; designation: string | null };
  payslip: Payslip | null;
  previous: (PayBreakdown & { month: string }) | null;
  configuredSalary: string | null;
}

export function EmployeePayroll({ organizationId, employeeId, month, mode, onClose, canManage, canApprove, canPay }: {
  organizationId: string;
  employeeId: string;
  month: string;
  mode: PayrollDialogMode;
  onClose: () => void;
} & PayrollPermissions) {
  const [pendingAction, setPendingAction] = useState<PayrollAction | null>(null);
  const path = `/api/payroll/employees/${encodeURIComponent(employeeId)}/${month}`;
  const queryKey = ["payroll", organizationId, employeeId, month];
  const queryClient = useQueryClient();
  const { data, error, isLoading, refetch } = useQuery({
    queryKey,
    queryFn: () => api.get<PayrollResponse>(path),
  });

  function updatePayslip(payslip: Payslip) {
    queryClient.setQueryData<PayrollResponse>(queryKey, (cached) => cached ? { ...cached, payslip, previous: null } : undefined);
    void refreshDirectory();
  }

  function refreshDirectory() {
    return queryClient.invalidateQueries({ queryKey: ["payroll", organizationId, "employees"] });
  }

  async function transition(action: PayrollAction, paymentReference?: string) {
    const current = data?.payslip;
    if (!current || pendingAction) return;
    setPendingAction(action);
    try {
      const updated = await api.post<Payslip>(`${path}/${action}`, { revision: current.revision, paymentReference });
      updatePayslip(updated);
      toast.success(ACTION_MESSAGE[action]);
      if (action === "pay") onClose();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Couldn't update payroll. Please try again.");
      if (error instanceof ApiError && error.status === 409) await Promise.all([refetch(), refreshDirectory()]);
    } finally {
      setPendingAction(null);
    }
  }

  const payslip = data?.payslip;
  const canEditDraft = mode === "edit" && canManage && (!payslip || payslip.status === "DRAFT");
  const canRecordPayment = mode === "pay" && canPay && payslip?.status === "APPROVED";

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pendingAction) onClose(); }}>
      <DialogContent size="lg" showClose={pendingAction === null} onCloseAutoFocus={(event) => {
        const action = document.getElementById(`payroll-action-${employeeId}-${mode}`);
        const trigger = action && !action.matches(":disabled") ? action
          : document.getElementById(`payroll-action-${employeeId}-view`) ?? document.getElementById("payroll-search");
        if (trigger) {
          event.preventDefault();
          trigger.focus();
        }
      }}>
        <DialogHeader>
          <DialogTitle>{DIALOG_TITLE[mode]}</DialogTitle>
          <DialogDescription>
            {data ? `${data.employee.name} · ` : ""}{formatMonthLabel(month)}
          </DialogDescription>
        </DialogHeader>
        {canRecordPayment && payslip ? (
          <PaymentForm payslip={payslip} pending={pendingAction === "pay"} onPay={(reference) => transition("pay", reference)} />
        ) : (
          <DialogBody className="space-y-4">
            {isLoading ? <Skeleton className="h-52 w-full" /> : error || !data ? (
              <PageError
                description={error instanceof ApiError ? error.message : "Couldn't load payroll."}
                action={<Button variant="outline" onClick={() => refetch()}>Retry</Button>}
              />
            ) : canEditDraft ? (
              <PayrollForm
                key={payslip?.revision ?? 0}
                saved={payslip ?? null}
                previous={data.previous}
                configuredSalary={data.configuredSalary}
                path={path}
                onSave={updatePayslip}
                onConflict={() => Promise.all([refetch(), refreshDirectory()])}
                onReview={() => transition("review")}
                reviewing={pendingAction === "review"}
              />
            ) : payslip ? (
              <PayslipCard payslip={payslip}>
                {mode === "edit" && payslip.status === "REVIEWED" && (
                  <ReviewedActions payslip={payslip} canManage={canManage} canApprove={canApprove} pending={pendingAction} onTransition={transition} />
                )}
                {mode === "pay" && <p className="text-sm text-muted-foreground">Payment is unavailable for this payroll.</p>}
              </PayslipCard>
            ) : (
              <p className="text-sm text-muted-foreground">There is no saved payslip for this month.</p>
            )}
          </DialogBody>
        )}
      </DialogContent>
    </Dialog>
  );
}

function PayrollForm({ saved, previous, configuredSalary, path, onSave, onConflict, onReview, reviewing }: {
  saved: Payslip | null;
  previous: PayrollResponse["previous"];
  configuredSalary: string | null;
  path: string;
  onSave: (payslip: Payslip) => void;
  onConflict: () => Promise<unknown>;
  onReview: () => Promise<void>;
  reviewing: boolean;
}) {
  const defaults = saved ?? previous;
  const { register, control, handleSubmit, formState: { errors, isSubmitting, isDirty } } = useForm<Amounts>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      baseSalary: saved?.baseSalary ?? configuredSalary ?? previous?.baseSalary ?? "",
      allowances: defaults?.allowances ?? "0.00",
      deductions: defaults?.deductions ?? "0.00",
    },
  });
  const [base, allowances, deductions] = useWatch({ control, name: ["baseSalary", "allowances", "deductions"] });
  const net = previewNetPay(base, allowances, deductions);
  const needsCorrection = net !== null && net < 0;

  async function save(values: Amounts) {
    try {
      const payslip = await api.put<Payslip>(path, { ...values, revision: saved?.revision });
      onSave(payslip);
      toast.success("Payroll draft saved.");
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Couldn't save payroll. Please try again.");
      if (error instanceof ApiError && error.status === 409) await onConflict();
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Monthly pay</CardTitle>
        {configuredSalary !== null && (
          <p className="text-sm text-muted-foreground">Base salary comes from the employee profile for this month.</p>
        )}
        {previous && (
          <p className="text-sm text-muted-foreground">{configuredSalary !== null ? "Allowances and deductions" : "Amounts"} from {formatMonthLabel(previous.month)} are filled in. Review them before saving this month.</p>
        )}
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(save)} className="space-y-4" noValidate>
          <fieldset disabled={isSubmitting || reviewing} className="grid gap-4 sm:grid-cols-3">
            {AMOUNT_FIELDS.map(({ name, label }) => (
              <FormField key={name} label={`${label} (৳)`} error={errors[name]?.message} required={name === "baseSalary"}>
                <Input inputMode="decimal" maxLength={13} {...register(name)} />
              </FormField>
            ))}
          </fieldset>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <p aria-live="polite" className="text-sm">
              Net pay <strong className="ml-2 tabular-nums">{net === null || needsCorrection ? "—" : formatMoney((net / 100).toFixed(2))}</strong>
              {needsCorrection && <span className="ml-2 text-destructive">Check deductions.</span>}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant={saved && !isDirty ? "outline" : "default"} disabled={reviewing || Boolean(saved && !isDirty)} loading={isSubmitting} loadingText="Saving…">Save payroll</Button>
              {saved && (
                <Button type="button" variant={isDirty ? "outline" : "default"} disabled={isSubmitting || isDirty} loading={reviewing} onClick={onReview}>
                  Mark reviewed
                </Button>
              )}
            </div>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function PayslipCard({ payslip, children }: { payslip: Payslip; children: React.ReactNode }) {
  const status = PAYROLL_STATUS[payslip.status];
  const rows = [
    ["Base salary", payslip.baseSalary],
    ["Allowances", payslip.allowances],
    ["Gross pay", payslip.grossPay],
    ["Deductions", payslip.deductions],
  ] as const;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>Payslip</CardTitle>
            <Badge variant={status.variant}>{status.label}</Badge>
          </div>
          <p className="font-medium">{payslip.hotelName}</p>
          <p className="text-sm text-muted-foreground">{formatMonthLabel(payslip.month)}</p>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <p className="font-medium">{payslip.employeeName}</p>
          <p className="text-sm text-muted-foreground">{[payslip.designation, payslip.department].filter(Boolean).join(" · ")}</p>
        </div>
        <dl className="divide-y divide-border border-y border-border text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3 py-2">
              <dt>{label}</dt><dd className="tabular-nums">{formatMoney(value)}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-3 py-3 font-semibold">
            <dt>Net pay</dt><dd className="tabular-nums">{formatMoney(payslip.netPay)}</dd>
          </div>
        </dl>
        {payslip.paidAt && (
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-muted-foreground">Paid on</dt><dd>{new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: MARKET_TIMEZONE }).format(new Date(payslip.paidAt))}</dd></div>
            <div><dt className="text-muted-foreground">Payment reference</dt><dd className="break-all">{payslip.paymentReference}</dd></div>
          </dl>
        )}
        {children}
      </CardContent>
    </Card>
  );
}

function ReviewedActions({ payslip, canManage, canApprove, pending, onTransition }: {
  payslip: Payslip;
  canManage: boolean;
  canApprove: boolean;
  pending: PayrollAction | null;
  onTransition: (action: "reopen" | "approve") => Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="flex flex-wrap justify-end gap-2">
      {canManage && (
        <Button type="button" variant="outline" disabled={pending !== null} loading={pending === "reopen"} onClick={() => onTransition("reopen")}>
          Return to draft
        </Button>
      )}
      {canApprove && <Button disabled={pending !== null} onClick={() => setConfirming(true)}>Approve payroll</Button>}
      <Dialog open={confirming} onOpenChange={(open) => { if (!pending) setConfirming(open); }}>
        <DialogContent size="sm" showClose={!pending}>
          <DialogHeader>
            <DialogTitle>Approve payroll</DialogTitle>
            <DialogDescription>
              Approve {formatMonthLabel(payslip.month)} payroll for {formatMoney(payslip.netPay)} and lock the amounts.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline" disabled={pending !== null}>Cancel</Button></DialogClose>
            <Button type="button" loading={pending === "approve"} onClick={() => onTransition("approve")}>Approve payroll</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PaymentForm({ payslip, pending, onPay }: {
  payslip: Payslip;
  pending: boolean;
  onPay: (reference: string) => Promise<void>;
}) {
  const [reference, setReference] = useState("");
  const [referenceError, setReferenceError] = useState(false);

  return (
    <form onSubmit={(event) => {
      event.preventDefault();
      if (!reference.trim()) return setReferenceError(true);
      void onPay(reference.trim());
    }} noValidate>
      <DialogBody className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Record the completed payment of <strong className="text-foreground">{formatMoney(payslip.netPay)}</strong>.
        </p>
        <FormField label="Payment reference" required error={referenceError ? "Enter a payment reference." : undefined}>
          <Input
            value={reference}
            maxLength={120}
            disabled={pending}
            placeholder="e.g. Bank transfer reference"
            onChange={(event) => { setReference(event.target.value); setReferenceError(false); }}
          />
        </FormField>
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild><Button type="button" variant="outline" disabled={pending}>Cancel</Button></DialogClose>
        <Button type="submit" loading={pending}>Mark paid</Button>
      </DialogFooter>
    </form>
  );
}
