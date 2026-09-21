"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Mail, Pencil } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { PageError } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format-date";
import { OWNER_INVITATIONS_QUERY_KEY } from "./invitations-query";
import { EditInvitationDialog } from "./edit-invitation-dialog";
import { ReinviteInvitationButton } from "./reinvite-invitation-button";
import type { OwnerInvitation } from "./types";

// PENDING is the only status a Super Admin should be able to edit — its
// token still represents a live, unused invitation. ACCEPTED already has an
// account behind it, so neither action applies. EXPIRED/REVOKED can still
// safely receive a brand-new invitation (that's all re-invite does), just
// not an in-place edit of a historical record.
function canReinvite(status: OwnerInvitation["status"]): boolean {
  return status !== "ACCEPTED";
}

export function InvitationsTable() {
  const [editingInvitation, setEditingInvitation] = React.useState<OwnerInvitation | null>(null);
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
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Email</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Invited by</TableHead>
            <TableHead>Expires</TableHead>
            <TableHead>Created</TableHead>
            <TableHead className="text-right">Actions</TableHead>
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
              <TableCell>{formatDateTime(invitation.expiresAt)}</TableCell>
              <TableCell>{formatDateTime(invitation.createdAt)}</TableCell>
              <TableCell>
                <div className="flex items-center justify-end gap-2">
                  {invitation.status === "PENDING" && (
                    <Button
                      variant="outline"
                      size="sm"
                      icon={<Pencil />}
                      onClick={() => setEditingInvitation(invitation)}
                    >
                      Edit
                    </Button>
                  )}
                  {canReinvite(invitation.status) && (
                    <ReinviteInvitationButton invitationId={invitation.id} />
                  )}
                  {!canReinvite(invitation.status) && (
                    <span className="text-sm text-muted-foreground">—</span>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <EditInvitationDialog
        invitation={editingInvitation}
        onOpenChange={(open) => {
          if (!open) setEditingInvitation(null);
        }}
      />
    </>
  );
}
