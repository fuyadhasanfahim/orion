"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { api, ApiError } from "@orion/shared/api/client";
import { Button } from "@orion/ui/button";
import { Combobox } from "@orion/ui/combobox";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orion/ui/dialog";
import { FormField } from "@orion/ui/form-field";
import { toast } from "@orion/ui/toast";
import { INVITABLE_ROLE_OPTIONS } from "../../staff/_components/staff-role";
import type { StaffInvitationListItem } from "./types";

export function EditInvitationDialog({ invitation, onClose, onSaved }: {
  invitation: StaffInvitationListItem;
  onClose: () => void;
  onSaved: () => Promise<unknown>;
}) {
  const [role, setRole] = useState<string>(invitation.role);
  const edit = useMutation({
    mutationFn: () => api.patch(`/api/staff/invitations/${invitation.id}`, { role }),
    onSuccess: async () => {
      await onSaved();
      toast.success("Invitation updated.");
      onClose();
    },
  });

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !edit.isPending) onClose(); }}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Edit invitation</DialogTitle>
          <DialogDescription>{invitation.email}</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => { event.preventDefault(); edit.mutate(); }}>
          <DialogBody className="space-y-3">
            <FormField label="Role" required>
              <Combobox value={role} onChange={(value) => { if (value) setRole(value); }} options={INVITABLE_ROLE_OPTIONS}
                disabled={edit.isPending} clearable={false} />
            </FormField>
            {edit.error && <p role="alert" className="text-sm text-destructive">{edit.error instanceof ApiError ? edit.error.message : "Couldn’t update the invitation."}</p>}
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="ghost" disabled={edit.isPending}>Cancel</Button></DialogClose>
            <Button type="submit" disabled={role === invitation.role} loading={edit.isPending}>Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
