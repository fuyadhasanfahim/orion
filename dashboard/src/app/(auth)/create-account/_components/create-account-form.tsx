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
import { Turnstile, captchaHeaders } from "@/components/ui/turnstile";
import { signUp } from "@/lib/auth/client";

const schema = z
  .object({
    name: z.string().min(2, "Enter your full name"),
    email: z.string().trim().email("Enter a valid email"),
    password: z.string().min(8, "Must be at least 8 characters"),
    confirmPassword: z.string().min(1, "Please confirm your password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
  });

type FormValues = z.infer<typeof schema>;

/**
 * With an invitation (`token`) the email is fixed to the invited one; without
 * it this is self-serve sign-up for a free-trial hotel.
 */
export function CreateAccountForm({ invitedEmail, token }: { invitedEmail?: string; token?: string }) {
  const router = useRouter();
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [captcha, setCaptcha] = React.useState("");
  const [captchaKey, setCaptchaKey] = React.useState(0);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", email: invitedEmail ?? "", password: "", confirmPassword: "" },
  });

  async function onSubmit(values: FormValues) {
    setSubmitError(null);
    const { error } = await signUp.email({
      name: values.name,
      email: values.email,
      password: values.password,
      fetchOptions: { headers: captchaHeaders(captcha) },
    });

    if (error) {
      // A captcha token is single-use.
      setCaptcha("");
      setCaptchaKey((k) => k + 1);
      setSubmitError(error.message ?? "Couldn't create your account. Please try again.");
      return;
    }

    router.push(
      `/verify-email?email=${encodeURIComponent(values.email)}${token ? `&token=${encodeURIComponent(token)}` : ""}`,
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      {submitError && <Alert variant="destructive">{submitError}</Alert>}

      <FormField label="Full name" error={errors.name?.message} required>
        <Input placeholder="Your full name" prefix={<User />} {...register("name")} />
      </FormField>

      {invitedEmail ? (
        <FormField label="Email" description="From your invitation — this can't be changed.">
          <EmailInput prefix={<Mail />} disabled {...register("email")} />
        </FormField>
      ) : (
        <FormField label="Email" error={errors.email?.message} required description="We'll send a code to verify it.">
          <EmailInput prefix={<Mail />} placeholder="you@hotel.com" autoComplete="email" {...register("email")} />
        </FormField>
      )}

      <FormField label="Password" error={errors.password?.message} required>
        <PasswordInput placeholder="At least 8 characters" {...register("password")} />
      </FormField>

      <FormField label="Confirm password" error={errors.confirmPassword?.message} required>
        <PasswordInput placeholder="Re-enter your password" {...register("confirmPassword")} />
      </FormField>

      <Turnstile key={captchaKey} onToken={setCaptcha} action="sign-up" />

      <Button type="submit" fullWidth loading={isSubmitting} loadingText="Creating account…" icon={<Lock />}>
        Create account
      </Button>
    </form>
  );
}
