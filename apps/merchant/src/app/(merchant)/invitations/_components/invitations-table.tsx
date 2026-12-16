"use client";

import * as React from "react";
import { useDebouncedValue } from "@orion/shared/hooks/use-debounced-value";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail } from "lucide-react";
import { Card } from "@orion/ui/card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@orion/ui/table";
import { StatusBadge } from "@orion/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@orion/ui/tabs";
import { EmptyState } from "@orion/ui/empty-state";
import { Skeleton } from "@orion/ui/skeleton";
import { PageError } from "@orion/ui/alert";
import { Button } from "@orion/ui/button";
import { SearchInput } from "@orion/ui/search-input";
import { TablePagination, useTablePagination } from "@orion/ui/pagination";
import { ConfirmModal } from "@orion/ui/modal";
import { toast } from "@orion/ui/toast";
import { api, ApiError } from "@orion/shared/api/client";
import { formatDateTime } from "@orion/shared/format-date";
import type { TenantContext } from "@/lib/tenant/context";
import { can } from "@/lib/tenant/access";
import { TENANT_ROLE_LABEL } from "@/app/(merchant)/staff/_components/staff-role";
import { INVITATIONS_QUERY_KEY } from "./invitations-query";
import { InvitationsSummary } from "./invitations-summary";
import { InvitationDetailDialog } from "./invitation-detail-dialog";
import { EditInvitationDialog } from "./edit-invitation-dialog";
import { InvitationRowActions } from "./invitation-row-actions";
import type { InvitationStatus, StaffInvitationListItem, StaffInvitationListResponse } from "./types";
import { EMPLOYEES_QUERY_KEY } from "@/app/(merchant)/staff/_components/employee-query";
import { STATS_QUERY_KEY } from "@/app/(merchant)/_components/page-stats";


// Mirrors the server's requireStaffInvitationAccess (require-tenant-context.ts)
// — same OWNER/ADMIN-only gate the Invite Staff button already uses. UI hint
// only, the backend re-checks every request.

type FilterTab = "ALL" | InvitationStatus;

const FILTER_TABS: { value: FilterTab; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "PENDING", label: "Pending" },
  { value: "ACCEPTED", label: "Accepted" },
  { value: "EXPIRED", label: "Expired" },
  { value: "REVOKED", label: "Revoked" },
];

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

export function InvitationsTable({ organizationId, access }: { organizationId: string; access: TenantContext["access"] }) {
  const queryClient = useQueryClient();
  const canManage = can(access, "staff.invite");

  const table = useTablePagination();
  const { page, pageSize, params, setFilters } = table;
  const search = (params.get("search") ?? "").slice(0, 200);
  const status = params.get("status");
  const filter = FILTER_TABS.find((tab) => tab.value === status)?.value ?? "ALL";
  const [viewing, setViewing] = React.useState<StaffInvitationListItem | null>(null);
  const [editing, setEditing] = React.useState<StaffInvitationListItem | null>(null);
  const [copyingId, setCopyingId] = React.useState<string | null>(null);
  const [resendingId, setResendingId] = React.useState<string | null>(null);
  const [revoking, setRevoking] = React.useState<StaffInvitationListItem | null>(null);
  const [revokeLoading, setRevokeLoading] = React.useState(false);
  const [deleting, setDeleting] = React.useState<StaffInvitationListItem | null>(null);
  const [deleteLoading, setDeleteLoading] = React.useState(false);
  const debouncedSearch = useDebouncedValue(search, 400);

  const { data, isLoading, isError, refetch, isFetching, isPlaceholderData } = useQuery({
    queryKey: [...INVITATIONS_QUERY_KEY, organizationId, { search: debouncedSearch, filter, page, pageSize }],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        status: filter,
      });
      if (debouncedSearch) params.set("search", debouncedSearch);
      return api.get<StaffInvitationListResponse>(`/api/staff/invitations?${params.toString()}`);
    },
    placeholderData: (previous) => previous,
  });

  const invitations = data?.data ?? [];
  const filtering = search.length > 0 || filter !== "ALL";

  async function handleCopyLink(invitation: StaffInvitationListItem) {
    setCopyingId(invitation.id);
    try {
      const { url } = await api.get<{ url: string }>(`/api/staff/invitations/${invitation.id}/link`);
      await navigator.clipboard.writeText(url);
      toast.success("Invitation link copied.");
    } catch (error) {
      toast.error(errorMessage(error, "Couldn’t copy the invitation link."));
    } finally {
      setCopyingId(null);
    }
  }

  async function handleResend(invitation: StaffInvitationListItem) {
    setResendingId(invitation.id);
    try {
      await api.post(`/api/staff/invitations/${invitation.id}/resend`);
      toast.success("Invitation resent.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: INVITATIONS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: STATS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: EMPLOYEES_QUERY_KEY }),
      ]);
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't resend this invitation. Please try again."));
    } finally {
      setResendingId(null);
    }
  }

  async function handleRevoke() {
    if (!revoking) return;
    setRevokeLoading(true);
    try {
      await api.post(`/api/staff/invitations/${revoking.id}/revoke`);
      toast.success("Invitation revoked.");
      setRevoking(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: INVITATIONS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: STATS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: EMPLOYEES_QUERY_KEY }),
      ]);
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't revoke this invitation. Please try again."));
    } finally {
      setRevokeLoading(false);
    }
  }

  async function handleDelete() {
    if (!deleting) return;
    setDeleteLoading(true);
    try {
      await api.delete(`/api/staff/invitations/${deleting.id}`);
      toast.success("Invitation deleted.");
      setDeleting(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: INVITATIONS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: STATS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: EMPLOYEES_QUERY_KEY }),
      ]);
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't delete this invitation. Please try again."));
    } finally {
      setDeleteLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      {data?.summary && <InvitationsSummary summary={data.summary} />}

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput
          value={search}
          maxLength={200}
          onChange={(e) => setFilters({ search: e.target.value }, true)}
          onClear={() => setFilters({ search: null })}
          placeholder="Search invitations..."
          className="max-w-sm"
          loading={isFetching && !isLoading}
        />
        <Tabs value={filter} onValueChange={(value) => setFilters({ status: value === "ALL" ? null : value })}>
          <TabsList>
            {FILTER_TABS.map((tab) => (
              <TabsTrigger key={tab.value} value={tab.value}>
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      {isLoading ? (
        <Card className="space-y-3 p-6">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </Card>
      ) : isError ? (
        <Card className="p-6">
          <PageError
            description="Couldn't load invitations."
            action={
              <Button variant="outline" onClick={() => refetch()}>
                Retry
              </Button>
            }
          />
        </Card>
      ) : invitations.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            icon={<Mail />}
            title={filtering ? "No invitations match your filters." : "No invitations yet."}
          />
        </Card>
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Invited By</TableHead>
                <TableHead>Sent</TableHead>
                <TableHead>Expires</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invitations.map((invitation) => (
                <TableRow key={invitation.id}>
                  <TableCell>{invitation.email}</TableCell>
                  <TableCell>{TENANT_ROLE_LABEL[invitation.role]}</TableCell>
                  <TableCell>{invitation.invitedBy?.name ?? "—"}</TableCell>
                  <TableCell>{formatDateTime(invitation.createdAt)}</TableCell>
                  <TableCell>{formatDateTime(invitation.expiresAt)}</TableCell>
                  <TableCell>
                    <StatusBadge status={invitation.status} />
                  </TableCell>
                  <TableCell>
                    <InvitationRowActions
                      invitation={invitation}
                      canManage={canManage}
                      busy={resendingId === invitation.id || copyingId === invitation.id}
                      onView={() => setViewing(invitation)}
                      onEdit={() => setEditing(invitation)}
                      onCopy={() => handleCopyLink(invitation)}
                      onResend={() => handleResend(invitation)}
                      onRevoke={() => setRevoking(invitation)}
                      onDelete={() => setDeleting(invitation)}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}
      <TablePagination state={table} meta={data?.pagination} busy={isPlaceholderData} />

      {editing && <EditInvitationDialog invitation={editing} onClose={() => setEditing(null)}
        onSaved={() => queryClient.invalidateQueries({ queryKey: INVITATIONS_QUERY_KEY })} />}

      <InvitationDetailDialog invitation={viewing} onOpenChange={(open) => !open && setViewing(null)} />

      <ConfirmModal
        open={revoking !== null}
        onOpenChange={(open) => !open && setRevoking(null)}
        title="Revoke this invitation?"
        description={
          revoking
            ? `The invitation link sent to ${revoking.email} will no longer work. You can resend a new invitation afterward.`
            : undefined
        }
        confirmText="Revoke"
        destructive
        loading={revokeLoading}
        onConfirm={handleRevoke}
      />

      <ConfirmModal
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this invitation?"
        description={
          deleting
            ? `This permanently removes the invitation for ${deleting.email}. This cannot be undone.`
            : undefined
        }
        confirmText="Delete"
        destructive
        loading={deleteLoading}
        onConfirm={handleDelete}
      />
    </div>
  );
}
