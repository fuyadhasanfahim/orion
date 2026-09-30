"use client";

import { Eye, MoreVertical, RotateCcw, Ban, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dropdown,
  DropdownTrigger,
  DropdownContent,
  DropdownItem,
} from "@/components/ui/dropdown";
import type { StaffInvitationListItem } from "./types";

// Status -> available mutation actions. View is always available; Resend/
// Revoke/Delete depend on the invitation's current status (and, for the
// menu to render at all, on the viewer being allowed to manage invitations —
// see staff.schema.ts / require-tenant-context.ts's requireStaffInvitationAccess
// for the matching backend rule this only mirrors).
function canResend(status: StaffInvitationListItem["status"]): boolean {
  return status !== "ACCEPTED";
}
function canRevoke(status: StaffInvitationListItem["status"]): boolean {
  return status === "PENDING";
}
function canDelete(status: StaffInvitationListItem["status"]): boolean {
  return status === "REVOKED";
}

export function InvitationRowActions({
  invitation,
  canManage,
  busy,
  onView,
  onResend,
  onRevoke,
  onDelete,
}: {
  invitation: StaffInvitationListItem;
  canManage: boolean;
  busy: boolean;
  onView: () => void;
  onResend: () => void;
  onRevoke: () => void;
  onDelete: () => void;
}) {
  const showMenu =
    canManage &&
    (canResend(invitation.status) || canRevoke(invitation.status) || canDelete(invitation.status));

  return (
    <div className="flex items-center justify-end gap-1.5">
      <Button variant="outline" size="sm" icon={<Eye />} onClick={onView}>
        View
      </Button>
      {showMenu && (
        <Dropdown>
          <DropdownTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              aria-label={`More actions for ${invitation.email}`}
              disabled={busy}
            >
              <MoreVertical />
            </Button>
          </DropdownTrigger>
          <DropdownContent align="end">
            {canResend(invitation.status) && (
              <DropdownItem onSelect={onResend}>
                <RotateCcw />
                Resend
              </DropdownItem>
            )}
            {canRevoke(invitation.status) && (
              <DropdownItem onSelect={onRevoke}>
                <Ban />
                Revoke
              </DropdownItem>
            )}
            {canDelete(invitation.status) && (
              <DropdownItem destructive onSelect={onDelete}>
                <Trash2 />
                Delete
              </DropdownItem>
            )}
          </DropdownContent>
        </Dropdown>
      )}
    </div>
  );
}
