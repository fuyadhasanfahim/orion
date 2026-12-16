"use client";

import { Ban, Eye, Link2, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { IconButton } from "@orion/ui/icon-button";
import type { StaffInvitationListItem } from "./types";

export function InvitationRowActions({ invitation, canManage, busy, onView, onEdit, onCopy, onResend, onRevoke, onDelete }: {
  invitation: StaffInvitationListItem;
  canManage: boolean;
  busy: boolean;
  onView: () => void;
  onEdit: () => void;
  onCopy: () => void;
  onResend: () => void;
  onRevoke: () => void;
  onDelete: () => void;
}) {
  const pending = invitation.status === "PENDING";
  const email = invitation.email;
  return (
    <div className="flex items-center justify-end gap-1" role="group" aria-label={`Actions for ${email}`}>
      <IconButton label={`View invitation for ${email}`} tooltip="View" icon={<Eye />} onClick={onView} />
      {canManage && (
        <>
          <IconButton label={`Edit invitation for ${email}`} tooltip="Edit" icon={<Pencil />} disabled={!pending || busy} onClick={onEdit} />
          <IconButton label={`Copy link for ${email}`} tooltip="Copy link" icon={<Link2 />} disabled={!pending || busy} onClick={onCopy} />
          <IconButton label={`Resend invitation to ${email}`} tooltip="Resend" icon={<RotateCcw />} disabled={invitation.status === "ACCEPTED" || busy} onClick={onResend} />
          <IconButton label={`Revoke invitation for ${email}`} tooltip="Revoke" icon={<Ban />} disabled={!pending || busy} onClick={onRevoke} />
          <IconButton label={`Delete invitation for ${email}`} tooltip="Delete" icon={<Trash2 />} disabled={invitation.status !== "REVOKED" || busy} onClick={onDelete} />
        </>
      )}
    </div>
  );
}
