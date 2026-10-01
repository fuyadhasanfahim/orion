"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Lock, Mail, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, EmailInput } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { FormField } from "@/components/ui/form-field";
import { Alert } from "@/components/ui/alert";
import { api, ApiError } from "@/lib/api";

const schema = z
  .object({
    name: z.string().trim().min(2, "Enter your full name"),
    password: z.string().min(8, "Must be at least 8 characters"),
    confirmPassword: z.string().min(1, "Please confirm your password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
  });

type FormValues = z.infer<typeof schema>;

export function SetupAccountForm({ token, email }: { token: string; email: string }) {
  const router = useRouter();
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", password: "", confirmPassword: "" },
  });

  async function onSubmit(values: FormValues) {
    setSubmitError(null);
    try {
      // Email is never sent — the server resolves it from the invitation
      // token, the only source of truth for which address this account is
      // created for.
      await api.post(`/api/invitations/${encodeURIComponent(token)}/setup`, {
        name: values.name,
        password: values.password,
        confirmPassword: values.confirmPassword,
      });
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setSubmitError(
        err instanceof ApiError ? err.message : "Couldn't create your account. Please try again.",
      );
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      {submitError && <Alert variant="destructive">{submitError}</Alert>}

      <FormField label="Full name" error={errors.name?.message} required>
        <Input placeholder="Your full name" prefix={<User />} {...register("name")} />
      </FormField>

      <FormField label="Email" description="From your invitation — this can't be changed.">
        <EmailInput prefix={<Mail />} value={email} disabled readOnly />
      </FormField>

      <FormField label="Password" error={errors.password?.message} required>
        <PasswordInput placeholder="At least 8 characters" {...register("password")} />
      </FormField>

      <FormField label="Confirm password" error={errors.confirmPassword?.message} required>
        <PasswordInput placeholder="Re-enter your password" {...register("confirmPassword")} />
      </FormField>

      <Button
        type="submit"
        fullWidth
        loading={isSubmitting}
        loadingText="Creating your account…"
        icon={<Lock />}
      >
        Create Account & Join
      </Button>
    </form>
  );
}
