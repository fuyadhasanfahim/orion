"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Mail, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmailInput } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/api";

const schema = z.object({ email: z.string().email() });
type FormValues = z.infer<typeof schema>;

export function InviteUserForm() {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { email: "" } });

  async function onSubmit(values: FormValues) {
    try {
      await api.post("/api/invitations", values);
      toast.success("Invitation sent successfully.");
      reset();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Couldn't send the invitation. Please try again.";
      toast.error(message);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Invite user</CardTitle>
        <CardDescription>Send an email invitation to add someone to Orion.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="flex items-end gap-3" noValidate>
          <FormField label="Email" error={errors.email?.message} className="flex-1">
            <EmailInput placeholder="name@example.com" prefix={<Mail />} {...register("email")} />
          </FormField>
          <Button type="submit" loading={isSubmitting} loadingText="Sending…" icon={<Send />}>
            Send Invitation
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
