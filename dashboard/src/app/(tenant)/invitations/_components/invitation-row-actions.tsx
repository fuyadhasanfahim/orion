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
import { IconButton } from "@/components/ui/icon-button";
import { SimpleTooltip } from "@/components/ui/tooltip";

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
    <div className="flex items-center justify-end gap-1">
      <IconButton label="View details" icon={<Eye />} onClick={onView} />
      {showMenu && (
        <Dropdown>
          <SimpleTooltip label="More actions">
            <DropdownTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground hover:text-foreground"
                aria-label={`More actions for ${invitation.email}`}
                disabled={busy}
              >
                <MoreVertical />
              </Button>
            </DropdownTrigger>
          </SimpleTooltip>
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
