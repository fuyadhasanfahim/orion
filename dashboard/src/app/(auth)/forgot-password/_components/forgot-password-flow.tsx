"use client";

import * as React from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmailInput } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { FormField } from "@/components/ui/form-field";
import { OtpInput } from "@/components/ui/otp-input";
import { useCountdown } from "@/hooks/use-countdown";
import { emailOtp } from "@/lib/auth/client";

type Step = "email" | "otp" | "reset" | "success";

const emailSchema = z.object({ email: z.string().email("Enter a valid email address") });
const resetSchema = z
  .object({
    password: z.string().min(8, "Must be at least 8 characters"),
    confirmPassword: z.string().min(1, "Please confirm your password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
  });

export function ForgotPasswordFlow() {
  const [step, setStep] = React.useState<Step>("email");
  const [email, setEmail] = React.useState("");
  const [code, setCode] = React.useState("");
  const [otpInvalid, setOtpInvalid] = React.useState(false);
  const { remaining, isDone, restart } = useCountdown(60);

  const emailForm = useForm<{ email: string }>({
    resolver: zodResolver(emailSchema),
    defaultValues: { email: "" },
  });
  const resetForm = useForm<z.infer<typeof resetSchema>>({
    resolver: zodResolver(resetSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  async function handleSendEmail(values: { email: string }) {
    setEmail(values.email);
    // Generic response regardless of whether the account exists — avoids
    // account enumeration, matching Better Auth's own OTP endpoint behavior.
    await emailOtp.requestPasswordReset({ email: values.email });
    setStep("otp");
  }

  async function handleVerifyOtp(value: string) {
    const { error } = await emailOtp.checkVerificationOtp({
      email,
      otp: value,
      type: "forget-password",
    });
    if (!error) {
      setOtpInvalid(false);
      setStep("reset");
    } else {
      setOtpInvalid(true);
    }
  }

  async function handleResend() {
    if (!isDone) return;
    restart();
    setCode("");
    setOtpInvalid(false);
    await emailOtp.requestPasswordReset({ email });
  }

  async function handleReset(values: z.infer<typeof resetSchema>) {
    const { error } = await emailOtp.resetPassword({
      email,
      otp: code,
      password: values.password,
    });
    if (error) {
      setOtpInvalid(true);
      setStep("otp");
      return;
    }
    setStep("success");
  }

  return (
    <AnimatePresence mode="wait">
      {step === "email" && (
        <motion.form
          key="email"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onSubmit={emailForm.handleSubmit(handleSendEmail)}
          className="space-y-5"
          noValidate
        >
          <FormField label="Email" error={emailForm.formState.errors.email?.message} required>
            <EmailInput placeholder="you@hotel.com" prefix={<Mail />} {...emailForm.register("email")} />
          </FormField>
          <Button type="submit" fullWidth loading={emailForm.formState.isSubmitting} loadingText="Sending…">
            Send reset code
          </Button>
          <p className="text-center text-sm">
            <Link href="/sign-in" className="font-medium text-accent hover:underline">
              Back to sign in
            </Link>
          </p>
        </motion.form>
      )}

      {step === "otp" && (
        <motion.div
          key="otp"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="space-y-5"
        >
          <p className="text-sm text-muted-foreground">
            Enter the code sent to <span className="font-medium text-foreground">{email}</span>
          </p>
          <OtpInput
            value={code}
            onChange={(v) => {
              setCode(v);
              if (otpInvalid) setOtpInvalid(false);
            }}
            onComplete={handleVerifyOtp}
            invalid={otpInvalid}
          />
          {otpInvalid && (
            <p role="alert" className="text-sm text-destructive">
              That code doesn&rsquo;t look right — please try again.
            </p>
          )}
          <Button fullWidth disabled={code.length !== 6} onClick={() => handleVerifyOtp(code)}>
            Verify code
          </Button>
          <div className="text-center text-sm text-muted-foreground">
            {isDone ? (
              <button type="button" onClick={handleResend} className="font-medium text-accent hover:underline">
                Resend code
              </button>
            ) : (
              <span>Resend code in {remaining}s</span>
            )}
          </div>
        </motion.div>
      )}

      {step === "reset" && (
        <motion.form
          key="reset"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onSubmit={resetForm.handleSubmit(handleReset)}
          className="space-y-5"
          noValidate
        >
          <FormField label="New password" error={resetForm.formState.errors.password?.message} required>
            <PasswordInput placeholder="At least 8 characters" {...resetForm.register("password")} />
          </FormField>
          <FormField
            label="Confirm new password"
            error={resetForm.formState.errors.confirmPassword?.message}
            required
          >
            <PasswordInput placeholder="Re-enter your password" {...resetForm.register("confirmPassword")} />
          </FormField>
          <Button
            type="submit"
            fullWidth
            loading={resetForm.formState.isSubmitting}
            loadingText="Resetting…"
          >
            Reset password
          </Button>
        </motion.form>
      )}

      {step === "success" && (
        <motion.div
          key="success"
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-col items-center gap-4 py-4 text-center"
        >
          <span className="flex size-14 items-center justify-center rounded-full bg-success/10 text-success glow-accent-sm">
            <CheckCircle2 className="size-7" />
          </span>
          <div className="space-y-1.5">
            <h2 className="text-lg font-semibold text-foreground">Password reset</h2>
            <p className="max-w-xs text-sm text-muted-foreground">
              Your password has been updated. Sign in with your new password.
            </p>
          </div>
          <Button asChild fullWidth>
            <Link href="/sign-in">Back to sign in</Link>
          </Button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
