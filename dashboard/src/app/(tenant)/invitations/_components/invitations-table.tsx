"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { PageError } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { Pagination } from "@/components/ui/pagination";
import { ConfirmModal } from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/api";
import { formatDateTime } from "@/lib/format-date";
import type { TenantContext } from "@/lib/tenant/context";
import { hasTenantRole } from "@/lib/tenant/access";
import { TENANT_ROLE_LABEL } from "@/app/(tenant)/staff/_components/staff-role";
import { INVITATIONS_QUERY_KEY } from "./invitations-query";
import { InvitationsSummary } from "./invitations-summary";
import { InvitationDetailDialog } from "./invitation-detail-dialog";
import { InvitationRowActions } from "./invitation-row-actions";
import type { InvitationStatus, StaffInvitationListItem, StaffInvitationListResponse } from "./types";
import { STATS_QUERY_KEY } from "@/app/(tenant)/_components/page-stats";

const PAGE_SIZE = 20;

// Mirrors the server's requireStaffInvitationAccess (require-tenant-context.ts)
// — same OWNER/ADMIN-only gate the Invite Staff button already uses. UI hint
// only, the backend re-checks every request.
const INVITATION_MUTATION_ROLES = ["OWNER", "ADMIN"];

type FilterTab = "ALL" | InvitationStatus;

const FILTER_TABS: { value: FilterTab; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "PENDING", label: "Pending" },
  { value: "ACCEPTED", label: "Accepted" },
  { value: "EXPIRED", label: "Expired" },
  { value: "REVOKED", label: "Revoked" },
];

// Same inline debounce idiom the Guests/Staff tables use (no shared
// debounce hook exists in this codebase yet).
function useDebouncedValue(value: string, delayMs: number): string {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

export function InvitationsTable({ access }: { access: TenantContext["access"] }) {
  const queryClient = useQueryClient();
  const canManage = hasTenantRole(access, INVITATION_MUTATION_ROLES);

  const [search, setSearch] = React.useState("");
  const [filter, setFilter] = React.useState<FilterTab>("ALL");
  const [page, setPage] = React.useState(1);
  const [viewing, setViewing] = React.useState<StaffInvitationListItem | null>(null);
  const [resendingId, setResendingId] = React.useState<string | null>(null);
  const [revoking, setRevoking] = React.useState<StaffInvitationListItem | null>(null);
  const [revokeLoading, setRevokeLoading] = React.useState(false);
  const [deleting, setDeleting] = React.useState<StaffInvitationListItem | null>(null);
  const [deleteLoading, setDeleteLoading] = React.useState(false);
  const debouncedSearch = useDebouncedValue(search, 400);

  // Reset back to page 1 whenever the (debounced) search term or filter
  // changes — see the identical pattern in guests-table.tsx/staff-table.tsx.
  const [prevKey, setPrevKey] = React.useState(`${debouncedSearch}:${filter}`);
  const currentKey = `${debouncedSearch}:${filter}`;
  if (currentKey !== prevKey) {
    setPrevKey(currentKey);
    setPage(1);
  }

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: [...INVITATIONS_QUERY_KEY, { search: debouncedSearch, filter, page, pageSize: PAGE_SIZE }],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(PAGE_SIZE),
        status: filter,
      });
      if (debouncedSearch) params.set("search", debouncedSearch);
      return api.get<StaffInvitationListResponse>(`/api/staff/invitations?${params.toString()}`);
    },
    placeholderData: (previous) => previous,
  });

  const invitations = data?.data ?? [];
  const pagination = data?.pagination;
  const filtering = search.length > 0 || filter !== "ALL";

  async function handleResend(invitation: StaffInvitationListItem) {
    setResendingId(invitation.id);
    try {
      await api.post(`/api/staff/invitations/${invitation.id}/resend`);
      toast.success("Invitation resent.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: INVITATIONS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: STATS_QUERY_KEY }),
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
      // Deleting the last row on a page beyond the first would otherwise
      // strand the viewer on a now-empty page.
      if (invitations.length === 1 && page > 1) {
        setPage(page - 1);
      } else {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: INVITATIONS_QUERY_KEY }),
          queryClient.invalidateQueries({ queryKey: STATS_QUERY_KEY }),
        ]);
      }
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
          onChange={(e) => setSearch(e.target.value)}
          onClear={() => setSearch("")}
          placeholder="Search invitations..."
          className="max-w-sm"
          loading={isFetching && !isLoading}
        />
        <Tabs value={filter} onValueChange={(value) => setFilter(value as FilterTab)}>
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
                <TableHead className="text-right">Action</TableHead>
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
                      busy={resendingId === invitation.id}
                      onView={() => setViewing(invitation)}
                      onResend={() => handleResend(invitation)}
                      onRevoke={() => setRevoking(invitation)}
                      onDelete={() => setDeleting(invitation)}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {pagination && (
            <Pagination
              page={pagination.page}
              pageCount={pagination.totalPages}
              onPageChange={setPage}
              disabled={isFetching}
            />
          )}
        </>
      )}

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
