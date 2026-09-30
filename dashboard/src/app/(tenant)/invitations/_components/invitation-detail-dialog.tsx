import { StatusBadge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format-date";
import { TENANT_ROLE_LABEL } from "@/app/(tenant)/staff/_components/staff-role";
import type { StaffInvitationListItem } from "./types";

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="text-sm text-foreground">{value}</dd>
    </div>
  );
}

export function InvitationDetailDialog({
  invitation,
  onOpenChange,
}: {
  invitation: StaffInvitationListItem | null;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={invitation !== null} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Invitation details</DialogTitle>
          <DialogDescription>Sent invitation to join your organization.</DialogDescription>
        </DialogHeader>

        {invitation && (
          <DialogBody className="space-y-6">
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label="Email" value={invitation.email} />
              <Field label="Role" value={TENANT_ROLE_LABEL[invitation.role]} />
              <Field label="Status" value={<StatusBadge status={invitation.status} />} />
            </dl>

            <dl className="grid grid-cols-1 gap-4 border-t border-border pt-4 sm:grid-cols-3">
              <Field
                label="Invited By"
                value={invitation.invitedBy ? invitation.invitedBy.name : "—"}
              />
              <Field label="Sent" value={formatDateTime(invitation.createdAt)} />
              <Field label="Expires" value={formatDateTime(invitation.expiresAt)} />
            </dl>

            {invitation.acceptedAt && (
              <dl className="grid grid-cols-1 gap-4 border-t border-border pt-4 sm:grid-cols-3">
                <Field label="Accepted At" value={formatDateTime(invitation.acceptedAt)} />
              </dl>
            )}
          </DialogBody>
        )}

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Close
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
