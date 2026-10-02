"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { KeyRound, Mail, User } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { FormField } from "@/components/ui/form-field";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth/client";
import { useT } from "@/lib/i18n/provider";

const nameSchema = z.object({ name: z.string().trim().min(1, "Enter your name").max(100) });

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: z.string().min(8, "At least 8 characters").max(128),
    confirmPassword: z.string(),
    signOutOthers: z.boolean(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
  });

/** The signed-in user's own name and password (Better Auth's user endpoints). */
export function ProfileSettings({ name, email }: { name: string; email: string }) {
  const t = useT();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">{t("Profile")}</h1>
        <p className="text-sm text-muted-foreground">{t("Your name and password.")}</p>
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <NameCard name={name} email={email} />
        <PasswordCard />
      </div>
    </div>
  );
}

function NameCard({ name, email }: { name: string; email: string }) {
  const t = useT();
  const router = useRouter();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<z.infer<typeof nameSchema>>({ resolver: zodResolver(nameSchema), defaultValues: { name } });

  async function onSubmit(values: z.infer<typeof nameSchema>) {
    const { error } = await authClient.updateUser({ name: values.name });
    if (error) {
      toast.error(error.message ?? "Couldn't save your name.");
      return;
    }
    reset(values);
    toast.success("Name updated.");
    // The header and sidebar read the name from the server session.
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("Account")}</CardTitle>
        <CardDescription>{t("Shown to your team and in the activity log.")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <FormField label={t("Name")} error={errors.name?.message} required>
            <Input prefix={<User />} autoComplete="name" {...register("name")} />
          </FormField>
          <FormField label={t("Email")} description={t("Your sign-in email can't be changed here.")}>
            <Input prefix={<Mail />} value={email} readOnly disabled />
          </FormField>
          <div className="flex justify-end">
            <Button type="submit" disabled={!isDirty} loading={isSubmitting} loadingText={t("Saving…")}>
              {t("Save")}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function PasswordCard() {
  const t = useT();
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof passwordSchema>>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "", signOutOthers: true },
  });

  const signOutOthers = useWatch({ control, name: "signOutOthers" });

  async function onSubmit(values: z.infer<typeof passwordSchema>) {
    const { error } = await authClient.changePassword({
      currentPassword: values.currentPassword,
      newPassword: values.newPassword,
      revokeOtherSessions: values.signOutOthers,
    });
    if (error) {
      toast.error(error.message ?? "Couldn't change your password.");
      return;
    }
    reset();
    toast.success("Password changed.");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("Password")}</CardTitle>
        <CardDescription>{t("Use at least 8 characters.")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <FormField label={t("Current password")} error={errors.currentPassword?.message} required>
            <PasswordInput prefix={<KeyRound />} {...register("currentPassword")} />
          </FormField>
          <FormField label={t("New password")} error={errors.newPassword?.message} required>
            <PasswordInput autoComplete="new-password" {...register("newPassword")} />
          </FormField>
          <FormField label={t("Confirm new password")} error={errors.confirmPassword?.message} required>
            <PasswordInput autoComplete="new-password" {...register("confirmPassword")} />
          </FormField>
          <label className="flex items-center gap-2 text-sm text-foreground">
            <Checkbox
              checked={signOutOthers}
              onCheckedChange={(checked) => setValue("signOutOthers", checked === true)}
            />
            {t("Sign out of other devices")}
          </label>
          <div className="flex justify-end">
            <Button type="submit" loading={isSubmitting} loadingText={t("Changing…")}>
              {t("Change password")}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
