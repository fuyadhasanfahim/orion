"use client";

import { useQuery } from "@tanstack/react-query";
import { Building2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { PageError } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { PLATFORM_ORGANIZATIONS_QUERY_KEY } from "./organizations-query";
import { ViewOrganizationButton } from "./view-organization-button";
import type { OrganizationListItem } from "./types";

export function OrganizationsTable() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: PLATFORM_ORGANIZATIONS_QUERY_KEY,
    queryFn: () => api.get<{ organizations: OrganizationListItem[] }>("/api/platform/organizations"),
  });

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

  const organizations = data?.organizations ?? [];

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
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Organization</TableHead>
          <TableHead>City</TableHead>
          <TableHead>Owner</TableHead>
          <TableHead>Members</TableHead>
          <TableHead>Created</TableHead>
          <TableHead className="text-right">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {organizations.map((organization) => (
          <TableRow key={organization.id}>
            <TableCell>{organization.name}</TableCell>
            <TableCell>{organization.city}</TableCell>
            <TableCell>
              {organization.owner ? (organization.owner.name ?? organization.owner.email) : "—"}
            </TableCell>
            <TableCell>{organization.memberCount}</TableCell>
            <TableCell>{new Date(organization.createdAt).toLocaleDateString()}</TableCell>
            <TableCell className="text-right">
              <ViewOrganizationButton organizationId={organization.id} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
