"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, UserCog, UserMinus, UsersRound } from "lucide-react";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { PageError } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { Pagination } from "@/components/ui/pagination";
import { api, ApiError } from "@/lib/api";
import { STAFF_QUERY_KEY } from "./staff-query";
import { StaffDetailDialog } from "./staff-detail-dialog";
import { TENANT_ROLE_LABEL } from "./staff-role";
import type { StaffListItem, StaffListResponse } from "./types";
import { IconButton } from "@/components/ui/icon-button";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { ConfirmModal } from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import { STATS_QUERY_KEY } from "@/app/(tenant)/_components/page-stats";
import { StaffRoleDialog } from "./staff-role-dialog";

const PAGE_SIZE = 20;

export interface StaffManageContext {
  canManage: boolean;
  isOwner: boolean;
  currentUserId: string;
}

export function StaffTable({ manage }: { manage: StaffManageContext }) {
  const queryClient = useQueryClient();
  const [changingRole, setChangingRole] = React.useState<StaffListItem | null>(null);
  const [removing, setRemoving] = React.useState<StaffListItem | null>(null);
  const [removeBusy, setRemoveBusy] = React.useState(false);

  // Mirrors staff.service guards: never the owner or yourself, and the
  // admin tier only for the owner.
  const manageable = (m: StaffListItem) =>
    manage.canManage &&
    m.role !== "OWNER" &&
    m.id !== manage.currentUserId &&
    (m.role !== "ADMIN" || manage.isOwner);

  async function handleRemove() {
    if (!removing) return;
    setRemoveBusy(true);
    try {
      await api.delete(`/api/staff/${removing.id}`);
      toast.success(`${removing.name} was removed from the hotel.`);
      setRemoving(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: STAFF_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: STATS_QUERY_KEY }),
      ]);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't remove this staff member.");
    } finally {
      setRemoveBusy(false);
    }
  }

  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [viewingId, setViewingId] = React.useState<string | null>(null);
  const debouncedSearch = useDebouncedValue(search, 400);

  // Reset back to page 1 whenever the (debounced) search term changes — see
  // the identical pattern in guests-table.tsx for why this runs during
  // render rather than in an effect.
  const [prevDebouncedSearch, setPrevDebouncedSearch] = React.useState(debouncedSearch);
  if (debouncedSearch !== prevDebouncedSearch) {
    setPrevDebouncedSearch(debouncedSearch);
    setPage(1);
  }

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: [...STAFF_QUERY_KEY, { search: debouncedSearch, page, pageSize: PAGE_SIZE }],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (debouncedSearch) params.set("search", debouncedSearch);
      return api.get<StaffListResponse>(`/api/staff?${params.toString()}`);
    },
    placeholderData: (previous) => previous,
  });

  const staff = data?.data ?? [];
  const pagination = data?.pagination;
  const searching = search.length > 0;

  return (
    <div className="space-y-4">
      <SearchInput
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        onClear={() => setSearch("")}
        placeholder="Search staff..."
        className="max-w-sm"
        loading={isFetching && !isLoading}
      />

      {isLoading ? (
        <Card className="space-y-3 p-6">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </Card>
      ) : isError ? (
        <Card className="p-6">
          <PageError
            description="Couldn't load staff."
            action={
              <Button variant="outline" onClick={() => refetch()}>
                Retry
              </Button>
            }
          />
        </Card>
      ) : staff.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            icon={<UsersRound />}
            title={searching ? "No staff found" : "No staff members yet."}
            description={searching ? "No staff match your search. Try a different name or email." : undefined}
          />
        </Card>
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {staff.map((member) => (
                <TableRow key={member.id}>
                  <TableCell>{member.name}</TableCell>
                  <TableCell>{member.email}</TableCell>
                  <TableCell>
                    <Badge>{TENANT_ROLE_LABEL[member.role]}</Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <IconButton label="View details" icon={<Eye />} onClick={() => setViewingId(member.id)} />
                      {manageable(member) && (
                        <>
                          <IconButton label="Change role" icon={<UserCog />} onClick={() => setChangingRole(member)} />
                          <IconButton label="Remove from hotel" icon={<UserMinus />} onClick={() => setRemoving(member)} />
                        </>
                      )}
                    </div>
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

      <StaffRoleDialog
        member={changingRole}
        canAssignAdmin={manage.isOwner}
        onOpenChange={(open) => !open && setChangingRole(null)}
      />

      <ConfirmModal
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Remove from hotel?"
        description={
          removing
            ? `${removing.name} will lose access to this hotel right away. Their past activity stays in the log, and you can invite them again later.`
            : undefined
        }
        confirmText="Remove"
        destructive
        loading={removeBusy}
        onConfirm={handleRemove}
      />

      <StaffDetailDialog
        open={viewingId !== null}
        staffId={viewingId}
        onOpenChange={(open) => !open && setViewingId(null)}
      />
    </div>
  );
}
