"use client";

import { useQuery } from "@tanstack/react-query";
import { Mail } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { PageError } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { OWNER_INVITATIONS_QUERY_KEY } from "./invitations-query";
import type { OwnerInvitation } from "./types";

export function InvitationsTable() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: OWNER_INVITATIONS_QUERY_KEY,
    queryFn: () => api.get<{ invitations: OwnerInvitation[] }>("/api/platform/invitations"),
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
          description="Couldn't load invitations."
          action={
            <Button variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          }
        />
      </Card>
    );
  }

  const invitations = data?.invitations ?? [];

  if (invitations.length === 0) {
    return (
      <Card className="p-6">
        <EmptyState
          icon={<Mail />}
          title="No hotel owner invitations yet"
          description="Invitations you send will appear here."
        />
      </Card>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Email</TableHead>
          <TableHead>Type</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Invited by</TableHead>
          <TableHead>Expires</TableHead>
          <TableHead>Created</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {invitations.map((invitation) => (
          <TableRow key={invitation.id}>
            <TableCell>{invitation.email}</TableCell>
            <TableCell>Hotel Owner</TableCell>
            <TableCell>
              <StatusBadge status={invitation.status} />
            </TableCell>
            <TableCell>{invitation.invitedByName ?? invitation.invitedByEmail ?? "—"}</TableCell>
            <TableCell>{new Date(invitation.expiresAt).toLocaleString()}</TableCell>
            <TableCell>{new Date(invitation.createdAt).toLocaleString()}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
