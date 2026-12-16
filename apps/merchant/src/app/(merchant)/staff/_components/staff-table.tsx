"use client";

import { useQuery } from "@tanstack/react-query";
import { UsersRound } from "lucide-react";
import { Card } from "@orion/ui/card";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@orion/ui/table";
import { Badge } from "@orion/ui/badge";
import { EmptyState } from "@orion/ui/empty-state";
import { Skeleton } from "@orion/ui/skeleton";
import { PageError } from "@orion/ui/alert";
import { Button } from "@orion/ui/button";
import { SearchInput } from "@orion/ui/search-input";
import { TablePagination, useTablePagination } from "@orion/ui/pagination";
import { api } from "@orion/shared/api/client";
import { StaffMemberActions, type StaffManageContext } from "./staff-member-actions";
import { STAFF_QUERY_KEY } from "./staff-query";
import { TENANT_ROLE_LABEL } from "./staff-role";
import type { StaffListResponse } from "./types";
import { useDebouncedValue } from "@orion/shared/hooks/use-debounced-value";

export function StaffTable({ organizationId, manage }: { organizationId: string; manage: StaffManageContext }) {
  const table = useTablePagination();
  const { page, pageSize, params, setFilters } = table;
  const search = (params.get("search") ?? "").slice(0, 200);
  const debouncedSearch = useDebouncedValue(search, 400);

  const { data, isLoading, isError, refetch, isFetching, isPlaceholderData } = useQuery({
    queryKey: [...STAFF_QUERY_KEY, organizationId, { search: debouncedSearch, page, pageSize }],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (debouncedSearch) params.set("search", debouncedSearch);
      return api.get<StaffListResponse>(`/api/staff?${params.toString()}`);
    },
    placeholderData: (previous) => previous,
  });

  const staff = data?.data ?? [];
  const searching = search.length > 0;

  return (
    <div className="space-y-4">
      <SearchInput
        value={search}
        maxLength={200}
        onChange={(e) => setFilters({ search: e.target.value }, true)}
        onClear={() => setFilters({ search: null })}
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
                      <StaffMemberActions member={member} manage={manage} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}
      <TablePagination state={table} meta={data?.pagination} busy={isPlaceholderData} />

    </div>
  );
}
