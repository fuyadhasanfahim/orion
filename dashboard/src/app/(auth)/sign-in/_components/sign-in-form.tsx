"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmailInput } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { FormField } from "@/components/ui/form-field";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert } from "@/components/ui/alert";
import { mockSignIn } from "@/lib/mock-auth";

const schema = z.object({
  email: z.string().min(1, "Email is required").email("Enter a valid email address"),
  password: z.string().min(1, "Password is required").min(6, "Must be at least 6 characters"),
  rememberMe: z.boolean().optional(),
});

type FormValues = z.infer<typeof schema>;

export function SignInForm() {
  const router = useRouter();
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "", rememberMe: true },
  });

  async function onSubmit(values: FormValues) {
    setSubmitError(null);
    try {
      await mockSignIn(values);
      router.push("/");
      router.refresh();
    } catch {
      setSubmitError("Something went wrong signing you in. Please try again.");
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      {submitError && <Alert variant="destructive">{submitError}</Alert>}

      <FormField label="Email" error={errors.email?.message} required>
        <EmailInput placeholder="you@hotel.com" prefix={<Mail />} {...register("email")} />
      </FormField>

      <FormField label="Password" error={errors.password?.message} required>
        <PasswordInput placeholder="••••••••" {...register("password")} />
      </FormField>

      <div className="flex items-center justify-between">
        <label className="flex items-center gap-2 text-sm text-foreground">
          <Controller
            control={control}
            name="rememberMe"
            render={({ field }) => (
              <Checkbox checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
            )}
          />
          Remember me
        </label>
        <Link href="/forgot-password" className="text-sm font-medium text-accent hover:underline">
          Forgot password?
        </Link>
      </div>

      <Button type="submit" fullWidth loading={isSubmitting} loadingText="Signing in…">
        Sign in
      </Button>

      <p className="text-center text-xs text-muted-foreground">
        Development mode — any email and password combination signs you in.
      </p>
    </form>
  );
}
