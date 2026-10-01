"use client";

import * as React from "react";
import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { TenantContext } from "@/lib/tenant/context";
import { can, isOwner } from "@/lib/tenant/access";
import { StaffTable } from "./staff-table";
import { InviteStaffDialog } from "./invite-staff-dialog";
import { StaffStatCards } from "@/app/(tenant)/_components/page-stats";

// Mirrors the server's requireStaffInvitationAccess (require-tenant-context.ts)
// — narrower than every other tenant mutation gate: OWNER/ADMIN only, not
// MANAGER. UI hint only, the backend re-checks every request.

export function StaffPageClient({
  access,
  currentUserId,
}: {
  access: TenantContext["access"];
  currentUserId: string;
}) {
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const canInvite = can(access, "staff.invite");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Staff</h1>
          <p className="text-sm text-muted-foreground">Manage your organization&rsquo;s team members.</p>
        </div>
        {canInvite && (
          <Button icon={<UserPlus />} onClick={() => setInviteOpen(true)}>
            Invite Staff
          </Button>
        )}
      </div>

      <StaffStatCards />

      <StaffTable
        manage={{
          canManage: can(access, "staff.manage"),
          isOwner: isOwner(access),
          currentUserId,
        }}
      />

      {canInvite && <InviteStaffDialog open={inviteOpen} onOpenChange={setInviteOpen} />}
    </div>
  );
}
