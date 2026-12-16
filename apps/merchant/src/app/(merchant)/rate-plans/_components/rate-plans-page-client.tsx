"use client";

import { TablePagination, paginationQuery, useTablePagination, type PageMeta } from "@orion/ui/pagination";
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { Button } from "@orion/ui/button";
import { Card } from "@orion/ui/card";
import { Badge } from "@orion/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@orion/ui/table";
import { EmptyState } from "@orion/ui/empty-state";
import { Skeleton } from "@orion/ui/skeleton";
import { PageError } from "@orion/ui/alert";
import { IconButton } from "@orion/ui/icon-button";
import { ConfirmModal } from "@orion/ui/modal";
import { toast } from "@orion/ui/toast";
import { api, ApiError } from "@orion/shared/api/client";
import { formatCalendarDate } from "@orion/shared/format-date";
import { can } from "@/lib/tenant/access";
import type { TenantContext } from "@/lib/tenant/context";
import { RatePlanFormDialog } from "./rate-plan-form-dialog";
import { KIND_LABEL, RATE_PLANS_QUERY_KEY, WEEKDAYS, describeAdjustment, type RatePlan } from "./types";

function when(plan: RatePlan): string {
  const parts: string[] = [];
  if (plan.startDate || plan.endDate) {
    parts.push(
      `${plan.startDate ? formatCalendarDate(plan.startDate) : "…"} – ${plan.endDate ? formatCalendarDate(plan.endDate) : "…"}`,
    );
  }
  if (plan.weekdays.length > 0) parts.push(plan.weekdays.map((d) => WEEKDAYS[d]).join(", "));
  return parts.join(" · ") || "Any night";
}

export function RatePlansPageClient({ access }: { access: TenantContext["access"] }) {
  const canManage = can(access, "rates.manage");
  const queryClient = useQueryClient();
  const [editing, setEditing] = React.useState<{ open: boolean; plan: RatePlan | null }>({ open: false, plan: null });
  const [deleting, setDeleting] = React.useState<RatePlan | null>(null);
  const [deleteLoading, setDeleteLoading] = React.useState(false);

  const pagination = useTablePagination();
  const { page, pageSize } = pagination;
  const { data, isLoading, isError, refetch, isPlaceholderData } = useQuery({
    queryKey: [...RATE_PLANS_QUERY_KEY, { page, pageSize }],
    queryFn: () => api.get<{ ratePlans: RatePlan[]; pagination: PageMeta }>(`/api/rate-plans?${paginationQuery(page, pageSize)}`),
    placeholderData: (previous) => previous,
  });
  const plans = data?.ratePlans ?? [];

  async function handleDelete() {
    if (!deleting) return;
    setDeleteLoading(true);
    try {
      await api.delete(`/api/rate-plans/${deleting.id}`);
      toast.success("Rate plan deleted.");
      setDeleting(null);
      await queryClient.invalidateQueries({ queryKey: RATE_PLANS_QUERY_KEY });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't delete this rate plan.");
    } finally {
      setDeleteLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Rate Plans</h1>
          <p className="text-sm text-muted-foreground">
            Season, weekend and corporate prices on top of each room type&rsquo;s base price. For each night the most
            specific rule wins: a corporate plan picked on the booking, then a season, then a weekend rate.
          </p>
        </div>
        {canManage && (
          <Button icon={<Plus />} onClick={() => setEditing({ open: true, plan: null })}>
            Add Rate Plan
          </Button>
        )}
      </div>

      {isLoading ? (
        <Card className="space-y-3 p-6">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </Card>
      ) : isError ? (
        <Card className="p-6">
          <PageError
            description="Couldn't load rate plans."
            action={
              <Button variant="outline" onClick={() => refetch()}>
                Retry
              </Button>
            }
          />
        </Card>
      ) : plans.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            icon={<Tags />}
            title="No rate plans yet"
            description="Every night is charged at the room type's base price until you add one."
          />
        </Card>
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Room type</TableHead>
                <TableHead>When</TableHead>
                <TableHead>Price</TableHead>
                {canManage && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {plans.map((plan) => (
                <TableRow key={plan.id} className={plan.active ? undefined : "opacity-60"}>
                  <TableCell className="font-medium">
                    {plan.name}
                    {!plan.active && (
                      <Badge variant="neutral" className="ml-2">
                        Off
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={plan.kind === "CORPORATE" ? "info" : plan.kind === "SEASONAL" ? "warning" : "neutral"}>
                      {KIND_LABEL[plan.kind]}
                    </Badge>
                  </TableCell>
                  <TableCell>{plan.roomTypeName ?? "All room types"}</TableCell>
                  <TableCell className="text-muted-foreground">{when(plan)}</TableCell>
                  <TableCell className="tabular-nums">{describeAdjustment(plan)}</TableCell>
                  {canManage && (
                    <TableCell>
                      <div className="flex items-center justify-end gap-1">
                        <IconButton label="Edit" icon={<Pencil />} onClick={() => setEditing({ open: true, plan })} />
                        <IconButton label="Delete" icon={<Trash2 />} onClick={() => setDeleting(plan)} />
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <TablePagination state={pagination} meta={data?.pagination} busy={isPlaceholderData} />
        </>
      )}

      <RatePlanFormDialog
        open={editing.open}
        plan={editing.plan}
        onOpenChange={(open) => setEditing((prev) => ({ ...prev, open }))}
      />
      <ConfirmModal
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete rate plan"
        description={
          deleting ? `Delete "${deleting.name}"? Existing bookings keep the prices they were made at.` : undefined
        }
        confirmText="Delete"
        destructive
        loading={deleteLoading}
        onConfirm={handleDelete}
      />
    </div>
  );
}
