"use client";

import * as React from "react";
import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { TenantContext } from "@/lib/tenant/context";
import { hasTenantRole } from "@/lib/tenant/access";
import { InviteStaffDialog } from "@/app/(tenant)/staff/_components/invite-staff-dialog";
import { InvitationsTable } from "./invitations-table";

// Mirrors the server's requireStaffInvitationAccess (require-tenant-context.ts)
// — same OWNER/ADMIN-only gate the Staff page's Invite Staff button uses.
// UI hint only, the backend re-checks every request.
const INVITATION_MUTATION_ROLES = ["OWNER", "ADMIN"];

export function InvitationsPageClient({ access }: { access: TenantContext["access"] }) {
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const canInvite = hasTenantRole(access, INVITATION_MUTATION_ROLES);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Invitations</h1>
          <p className="text-sm text-muted-foreground">Track invitations sent to your organization.</p>
        </div>
        {canInvite && (
          <Button icon={<UserPlus />} onClick={() => setInviteOpen(true)}>
            Invite Staff
          </Button>
        )}
      </div>

      <InvitationsTable access={access} />

      {canInvite && <InviteStaffDialog open={inviteOpen} onOpenChange={setInviteOpen} />}
    </div>
  );
}
