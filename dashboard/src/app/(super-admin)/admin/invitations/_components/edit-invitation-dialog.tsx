"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmailInput } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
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
import { toast } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/api";
import { OWNER_INVITATIONS_QUERY_KEY } from "./invitations-query";
import type { OwnerInvitation } from "./types";

const schema = z.object({ email: z.string().email() });
type FormValues = z.infer<typeof schema>;

export function EditInvitationDialog({
  invitation,
  onOpenChange,
}: {
  invitation: OwnerInvitation | null;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { email: "" } });

  // Reset the form to the invitation being edited each time the dialog opens.
  React.useEffect(() => {
    if (invitation) reset({ email: invitation.email });
  }, [invitation, reset]);

  async function onSubmit(values: FormValues) {
    if (!invitation) return;
    try {
      await api.patch(`/api/platform/invitations/${invitation.id}`, values);
      toast.success("Invitation updated — a fresh invite was sent to the new email.");
      onOpenChange(false);
      await queryClient.invalidateQueries({ queryKey: OWNER_INVITATIONS_QUERY_KEY });
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Couldn't update the invitation. Please try again.";
      toast.error(message);
    }
  }

  return (
    <Dialog open={invitation !== null} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Edit invitation</DialogTitle>
          <DialogDescription>
            Changing the email revokes this invitation and sends a fresh one to the new address.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <DialogBody>
            <FormField label="Email" error={errors.email?.message} required>
              <EmailInput placeholder="owner@example.com" prefix={<Mail />} {...register("email")} />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" loading={isSubmitting} loadingText="Saving…">
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
