"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Plus, UserRoundPlus } from "lucide-react";
import { api, ApiError } from "@orion/shared/api/client";
import { formatCalendarDate, formatDateTime } from "@orion/shared/format-date";
import { PageError } from "@orion/ui/alert";
import { Badge } from "@orion/ui/badge";
import { Button } from "@orion/ui/button";
import { Card } from "@orion/ui/card";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orion/ui/dialog";
import { EmptyState } from "@orion/ui/empty-state";
import { Skeleton } from "@orion/ui/skeleton";
import { toast } from "@orion/ui/toast";
import { LEAVE_STATUSES, LEAVE_TYPES, type LeaveRequest, type LeaveWorkspace } from "./leave-data";
import { LeaveRequestForm } from "./leave-request-form";

function leaveDates({ startDate, endDate }: LeaveRequest) {
  const first = formatCalendarDate(startDate.slice(0, 10));
  return startDate === endDate ? first : `${first} – ${formatCalendarDate(endDate.slice(0, 10))}`;
}

function LeaveStatus({ status }: { status: LeaveRequest["status"] }) {
  const { label, variant } = LEAVE_STATUSES[status];
  return <Badge variant={variant}>{label}</Badge>;
}

export function LeavePageClient({ scope, canApprove, canApplyForOthers, pendingOnly }: {
  scope: string;
  canApprove: boolean;
  canApplyForOthers: boolean;
  pendingOnly: boolean;
}) {
  const client = useQueryClient();
  const queryKey = ["leave", scope];
  const [form, setForm] = useState<"self" | "on-behalf">();
  const [selectedId, setSelectedId] = useState<string>();
  const { data, isPending, isError, refetch } = useQuery({
    queryKey,
    queryFn: () => api.get<LeaveWorkspace>("/api/leave"),
    refetchInterval: 60_000,
  });
  const requests = data?.requests ?? [];
  const visibleRequests = pendingOnly ? requests.filter(({ status }) => status === "PENDING") : requests;
  const selected = requests.find(({ id }) => id === selectedId);

  function refresh() {
    void client.invalidateQueries({ queryKey });
    void client.invalidateQueries({ queryKey: ["notifications"] });
  }

  function submitted() {
    setForm(undefined);
    refresh();
    toast.success("Leave request submitted.");
  }

  function decided(status: "APPROVED" | "REJECTED") {
    setSelectedId(undefined);
    refresh();
    if (status === "APPROVED") {
      void client.invalidateQueries({ queryKey: ["attendance"] });
      void client.invalidateQueries({ queryKey: ["own-check-in"] });
    }
    toast.success(status === "APPROVED" ? "Leave request approved." : "Leave request rejected.");
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Leave</h1>
        <div className="flex flex-wrap gap-2">
          {canApplyForOthers && Boolean(data?.employees.length) && <Button variant="outline" icon={<UserRoundPlus />}
            onClick={() => setForm("on-behalf")}>Apply on behalf</Button>}
          {data?.ownEmployee && <Button icon={<Plus />} onClick={() => setForm("self")}>Apply for leave</Button>}
        </div>
      </div>
      {canApprove && (
        <nav aria-label="Leave requests" className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant={pendingOnly ? "secondary" : "ghost"}>
            <Link href="/leave?view=pending" aria-current={pendingOnly ? "page" : undefined}>Pending</Link>
          </Button>
          <Button asChild size="sm" variant={!pendingOnly ? "secondary" : "ghost"}>
            <Link href="/leave?view=all" aria-current={!pendingOnly ? "page" : undefined}>All requests</Link>
          </Button>
        </nav>
      )}
      {isPending ? <Card className="space-y-3 p-4" aria-busy="true" aria-label="Loading leave requests">
        <Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" />
      </Card> : isError && !data ? <Card className="p-4">
        <PageError description="Couldn’t load leave requests." action={<Button variant="outline" onClick={() => refetch()}>Retry</Button>} />
      </Card> : visibleRequests.length === 0 ? <Card className="p-4">
        <EmptyState icon={<CalendarDays />} title={pendingOnly ? "No pending requests" : "No leave requests yet"}
          description={!canApprove && !data?.ownEmployee && !data?.employees.length
            ? "Ask your administrator to link your employee profile before applying." : undefined} />
      </Card> : (
        <Card>
          <ul className="divide-y divide-border" aria-label={pendingOnly ? "Pending leave requests" : "Leave requests"}>
            {visibleRequests.map((request) => (
              <li key={request.id} className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 px-4 py-3 sm:px-5">
                <div className="min-w-0 flex-[1_1_15rem]">
                  <p className="break-words text-sm font-medium text-foreground">{request.subject}</p>
                  <p className="break-words text-sm text-muted-foreground">{request.employee.name} · {LEAVE_TYPES[request.type]} · {leaveDates(request)}</p>
                </div>
                <div className="flex items-center gap-3">
                  <LeaveStatus status={request.status} />
                  <Button size="sm" variant="outline" aria-label={`View ${request.subject}, ${request.employee.name}`}
                    onClick={() => setSelectedId(request.id)}>View</Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {form === "self" && data?.ownEmployee && <LeaveRequestForm application={{ employee: data.ownEmployee }}
        onClose={() => setForm(undefined)} onSaved={submitted} />}
      {form === "on-behalf" && data && <LeaveRequestForm application={{ employees: data.employees }}
        onClose={() => setForm(undefined)} onSaved={submitted} />}
      {selected && <LeaveDetails key={selected.id} request={selected} canApprove={canApprove}
        onClose={() => setSelectedId(undefined)} onDecided={decided} onStale={refresh} />}
    </section>
  );
}

function LeaveDetails({ request, canApprove, onClose, onDecided, onStale }: {
  request: LeaveRequest;
  canApprove: boolean;
  onClose: () => void;
  onDecided: (status: "APPROVED" | "REJECTED") => void;
  onStale: () => void;
}) {
  const decision = useMutation({
    mutationFn: (status: "APPROVED" | "REJECTED") => api.patch<{ status: typeof status }>(
      `/api/leave/${encodeURIComponent(request.id)}/decision`, { status },
    ),
    onSuccess: ({ status }) => onDecided(status),
    onError: (error) => { if (error instanceof ApiError && error.status === 409) onStale(); },
  });
  const reviewable = canApprove && request.status === "PENDING";

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !decision.isPending) onClose(); }}>
      <DialogContent showClose={!decision.isPending}>
        <DialogHeader>
          <DialogTitle className="break-words">{request.subject}</DialogTitle>
          <DialogDescription>{request.employee.name}{request.employee.department ? ` · ${request.employee.department}` : ""}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <LeaveStatus status={request.status} />
            <span className="text-sm text-muted-foreground">{LEAVE_TYPES[request.type]} · {leaveDates(request)}</span>
          </div>
          <p className="whitespace-pre-wrap break-words text-sm text-foreground">{request.description}</p>
          <div className="space-y-1 border-t border-border pt-3 text-sm text-muted-foreground">
            <p>Submitted by {request.submittedByName} · {formatDateTime(request.submittedAt)}</p>
            {request.decidedAt && <p>{LEAVE_STATUSES[request.status].label} by {request.decidedByName} · {formatDateTime(request.decidedAt)}</p>}
          </div>
          {decision.error && <p role="alert" className="text-sm text-destructive">
            {decision.error instanceof ApiError ? decision.error.message : "Couldn’t save the decision. Try again."}
          </p>}
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild><Button variant="ghost" disabled={decision.isPending}>Close</Button></DialogClose>
          {reviewable && <>
            <Button variant="outline" disabled={decision.isPending} loading={decision.isPending && decision.variables === "REJECTED"}
              onClick={() => decision.mutate("REJECTED")}>Reject</Button>
            <Button disabled={decision.isPending} loading={decision.isPending && decision.variables === "APPROVED"}
              onClick={() => decision.mutate("APPROVED")}>Approve</Button>
          </>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
