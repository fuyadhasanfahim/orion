"use client";

import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Mail } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { EmailInput } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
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
import { STAFF_QUERY_KEY } from "./staff-query";
import { TENANT_ROLE_LABEL } from "./staff-role";
import type { StaffInvitableRole } from "./types";
// Also reused on /invitations (invitations-page-client.tsx) — invalidating
// both query keys keeps whichever page is open in sync, without a second
// invite dialog/component.
import { INVITATIONS_QUERY_KEY } from "@/app/(tenant)/invitations/_components/invitations-query";
import { STATS_QUERY_KEY } from "@/app/(tenant)/_components/page-stats";

const INVITABLE_ROLES: StaffInvitableRole[] = [
  "MANAGER",
  "RECEPTIONIST",
  "HOUSEKEEPER",
  "ACCOUNTANT",
  "MAINTENANCE",
];

const schema = z.object({
  email: z.string().email("Enter a valid email address"),
  role: z.enum(INVITABLE_ROLES, { message: "Select a role" }),
});

type FormValues = z.infer<typeof schema>;

const EMPTY_VALUES: FormValues = { email: "", role: "RECEPTIONIST" };

export function InviteStaffDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: EMPTY_VALUES });

  function handleOpenChange(next: boolean) {
    if (!next) reset(EMPTY_VALUES);
    onOpenChange(next);
  }

  async function onSubmit(values: FormValues) {
    try {
      await api.post("/api/staff/invitations", values);
      toast.success("Invitation sent.");
      handleOpenChange(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: STAFF_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: STATS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: INVITATIONS_QUERY_KEY }),
      ]);
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Couldn't send the invitation. Please try again.";
      toast.error(message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Invite staff</DialogTitle>
          <DialogDescription>
            Send an invitation to join your organization with a specific role.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <DialogBody className="space-y-4">
            <FormField label="Email" error={errors.email?.message} required>
              <EmailInput placeholder="name@example.com" prefix={<Mail />} {...register("email")} />
            </FormField>
            <FormField label="Role" error={errors.role?.message} required>
              <Controller
                control={control}
                name="role"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>{TENANT_ROLE_LABEL[field.value]}</SelectTrigger>
                    <SelectContent>
                      {INVITABLE_ROLES.map((role) => (
                        <SelectItem key={role} value={role}>
                          {TENANT_ROLE_LABEL[role]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" loading={isSubmitting} loadingText="Sending…">
              Send invitation
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
