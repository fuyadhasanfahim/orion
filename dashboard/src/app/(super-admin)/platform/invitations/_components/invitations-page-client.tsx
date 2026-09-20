"use client";

import { InviteOwnerDialog } from "./invite-owner-dialog";
import { InvitationsTable } from "./invitations-table";

export function InvitationsPageClient() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Invitations</h1>
          <p className="text-sm text-muted-foreground">Invite hotel owners to join Orion.</p>
        </div>
        <InviteOwnerDialog />
      </div>

      <InvitationsTable />
    </div>
  );
}
