"use client";

import { TablePagination, useClientPagination } from "@orion/ui/pagination";
import { useQuery } from "@tanstack/react-query";
import { Building2 } from "lucide-react";
import { Card } from "@orion/ui/card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@orion/ui/table";
import { EmptyState } from "@orion/ui/empty-state";
import { Skeleton } from "@orion/ui/skeleton";
import { PageError } from "@orion/ui/alert";
import { Button } from "@orion/ui/button";
import { api } from "@orion/shared/api/client";
import { PLATFORM_ORGANIZATIONS_QUERY_KEY } from "./organizations-query";
import { ViewOrganizationButton } from "./view-organization-button";
import type { OrganizationListItem } from "./types";

export function OrganizationsTable({ compact = false }: { compact?: boolean }) {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: PLATFORM_ORGANIZATIONS_QUERY_KEY,
    queryFn: () => api.get<{ organizations: OrganizationListItem[] }>("/api/platform/organizations"),
  });

  const organizations = data?.organizations ?? [];

  const table = useClientPagination(organizations);
  if (isLoading) {
    return (
      <Card className="space-y-3 p-6">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </Card>
    );
  }

  if (isError) {
    return (
      <Card className="p-6">
        <PageError
          description="Couldn't load organizations."
          action={
            <Button variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          }
        />
      </Card>
    );
  }

  if (organizations.length === 0) {
    return (
      <Card className="p-6">
        <EmptyState
          icon={<Building2 />}
          title="No organizations have been created yet"
          description="Organizations will appear here once hotel owners are onboarded."
        />
      </Card>
    );
  }

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Organization</TableHead>
            <TableHead>City</TableHead>
            <TableHead>Owner</TableHead>
            {!compact && <TableHead>Members</TableHead>}
            <TableHead>Created</TableHead>
            {!compact && <TableHead className="text-right">Actions</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {table.rows.map((organization) => (
            <TableRow key={organization.id}>
              <TableCell>{organization.name}</TableCell>
              <TableCell>{organization.city}</TableCell>
              <TableCell>
                {organization.owner ? (organization.owner.name ?? organization.owner.email) : "—"}
              </TableCell>
              {!compact && <TableCell>{organization.memberCount}</TableCell>}
              <TableCell>{new Date(organization.createdAt).toLocaleDateString()}</TableCell>
              {!compact && (<TableCell className="text-right">
                <ViewOrganizationButton organizationId={organization.id} />
              </TableCell>)}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <TablePagination state={table} meta={table.meta} />
    </>
  );
}
