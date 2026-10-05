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
import { toast } from "@/components/ui/toast";
import { useCountdown } from "@/hooks/use-countdown";
import { emailOtp } from "@/lib/auth/client";
import {
  fetchPasswordResetOtpStatus,
  isPasswordResetOtpRateLimitError,
  type PasswordResetOtpStatus,
} from "@/lib/password-reset-otp";
import { RateLimitInfo } from "./rate-limit-info";
import { Turnstile, captchaHeaders } from "@/components/ui/turnstile";

type Step = "email" | "otp" | "reset" | "success";

// Session-only (never localStorage) so a refresh on the OTP step doesn't drop
// the user back to square one. This is presentation state only — the actual
// remaining-attempts count is always re-fetched from the server, never
// trusted from here.
const OTP_STEP_SESSION_KEY = "orion:forgot-password:otp-step";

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

function readSavedOtpStepEmail(): string | null {
  try {
    const raw = sessionStorage.getItem(OTP_STEP_SESSION_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as { email?: string };
    return saved.email ?? null;
  } catch {
    return null;
  }
}

export function ForgotPasswordFlow() {
  // Starts on "email" (this page is statically prerendered, so there is no
  // `window`/sessionStorage at that point) and is corrected to "otp" right
  // after mount if a saved session marker exists — see the effect below.
  const [step, setStep] = React.useState<Step>("email");
  const [email, setEmail] = React.useState<string>("");
  const [code, setCode] = React.useState("");
  const [otpInvalid, setOtpInvalid] = React.useState(false);
  const [rateLimit, setRateLimit] = React.useState<PasswordResetOtpStatus | null>(null);
  // Bot check for sending (and resending) a code; single-use, reset after each send.
  const [captcha, setCaptcha] = React.useState("");
  const [captchaKey, setCaptchaKey] = React.useState(0);
  const { remaining, isDone, restart } = useCountdown(60);

  const emailForm = useForm<{ email: string }>({
    resolver: zodResolver(emailSchema),
    defaultValues: { email: "" },
  });
  const resetForm = useForm<z.infer<typeof resetSchema>>({
    resolver: zodResolver(resetSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  // One-time sync from an external system (sessionStorage) right after
  // mount — not a cascading state update, so the state prerendered on the
  // server (which has no `window`) is corrected exactly once here.
  React.useEffect(() => {
    const savedEmail = readSavedOtpStepEmail();
    if (savedEmail) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setEmail(savedEmail);
      setStep("otp");
    }
  }, []);

  React.useEffect(() => {
    try {
      if (step === "otp" && email) {
        sessionStorage.setItem(OTP_STEP_SESSION_KEY, JSON.stringify({ email }));
      } else {
        sessionStorage.removeItem(OTP_STEP_SESSION_KEY);
      }
    } catch {
      // Non-critical UI convenience only.
    }
  }, [step, email]);

  // The server (Redis) is the only source of truth for remaining attempts —
  // fetch it fresh whenever the OTP step is shown, including on restore.
  React.useEffect(() => {
    if (step !== "otp" || !email) return;
    fetchPasswordResetOtpStatus(email)
      .then(setRateLimit)
      .catch(() => {
        // Non-critical metadata — the resend/verify flow itself still works.
      });
  }, [step, email]);

  function applyRateLimitError(error: unknown): boolean {
    if (!isPasswordResetOtpRateLimitError(error)) return false;
    setRateLimit({
      limit: error.limit ?? 5,
      used: error.used ?? 5,
      remaining: error.remaining ?? 0,
      retryAt: error.retryAt ?? new Date().toISOString(),
      timezone: error.timezone ?? "Asia/Dhaka",
    });
    toast.error(error.message ?? "You've used all of today's reset codes.");
    return true;
  }

  async function handleSendEmail(values: { email: string }) {
    const { error } = await emailOtp.requestPasswordReset({
      email: values.email,
      fetchOptions: { headers: captchaHeaders(captcha) },
    });
    setCaptcha("");
    setCaptchaKey((k) => k + 1);
    if (error) {
      setEmail(values.email);
      if (applyRateLimitError(error)) return;
      toast.error(error.message ?? "Couldn't send the reset code. Please try again.");
      return;
    }
    // Generic response regardless of whether the account exists — avoids
    // account enumeration, matching Better Auth's own OTP endpoint behavior.
    setEmail(values.email);
    toast.success("If that email has an account, a reset code is on its way.");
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
    if (!isDone || rateLimit?.remaining === 0) return;
    restart();
    setCode("");
    setOtpInvalid(false);
    const { error } = await emailOtp.requestPasswordReset({ email, fetchOptions: { headers: captchaHeaders(captcha) } });
    setCaptcha("");
    setCaptchaKey((k) => k + 1);
    if (error) {
      if (applyRateLimitError(error)) return;
      toast.error(error.message ?? "Couldn't resend the code. Please try again.");
      return;
    }
    fetchPasswordResetOtpStatus(email)
      .then(setRateLimit)
      .catch(() => {
        // Non-critical metadata.
      });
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
    <>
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
          <Button
            type="submit"
            fullWidth
            disabled={rateLimit?.remaining === 0}
            loading={emailForm.formState.isSubmitting}
            loadingText="Sending…"
          >
            Send reset code
          </Button>
          {rateLimit && (
            <div className="flex justify-center">
              <RateLimitInfo status={rateLimit} />
            </div>
          )}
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
          <div className="flex flex-col items-center gap-2 text-center text-sm text-muted-foreground">
            {isDone ? (
              rateLimit?.remaining === 0 ? (
                <span className="font-medium text-muted-foreground/70">Resend code</span>
              ) : (
                <button
                  type="button"
                  onClick={handleResend}
                  className="font-medium text-accent hover:underline"
                >
                  Resend code
                </button>
              )
            ) : (
              <span>Resend code in {remaining}s</span>
            )}
            {rateLimit && <RateLimitInfo status={rateLimit} />}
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
    {(step === "email" || step === "otp") && (
      <div className="mt-4 flex justify-center">
        <Turnstile key={captchaKey} onToken={setCaptcha} action="password-reset" />
      </div>
    )}
    </>
  );
}
