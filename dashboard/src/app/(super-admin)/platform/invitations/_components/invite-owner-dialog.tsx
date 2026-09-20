"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { Mail, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmailInput } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import {
  Dialog,
  DialogTrigger,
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

const schema = z.object({ email: z.string().email() });
type FormValues = z.infer<typeof schema>;

export function InviteOwnerDialog() {
  const [open, setOpen] = React.useState(false);
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { email: "" } });

  async function onSubmit(values: FormValues) {
    try {
      await api.post("/api/platform/invitations", values);
      toast.success("Invitation sent successfully.");
      reset();
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey: OWNER_INVITATIONS_QUERY_KEY });
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Couldn't send the invitation. Please try again.";
      toast.error(message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button icon={<UserPlus />}>Invite Hotel Owner</Button>
      </DialogTrigger>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Invite hotel owner</DialogTitle>
          <DialogDescription>
            Send an invitation to create a hotel owner account and set up their organization.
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
            <Button type="submit" loading={isSubmitting} loadingText="Sending…">
              Send Invitation
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
