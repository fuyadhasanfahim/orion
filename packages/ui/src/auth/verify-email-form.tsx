"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2 } from "lucide-react";
import { Button } from "../ui/button";
import { OtpInput } from "../ui/otp-input";
import { Alert } from "../ui/alert";
import { useCountdown } from "@orion/shared/hooks/use-countdown";
import { emailOtp } from "@orion/shared/auth/client";
import { api } from "@orion/shared/api/client";
import type { InvitationType } from "@orion/shared/invitation-types";

type Status = "idle" | "verifying" | "invalid" | "success";

export function VerifyEmailForm({
  email,
  token = null,
  invitationType = null,
  defaultDestination = "/onboarding",
}: {
  email: string | null;
  token?: string | null;
  invitationType?: InvitationType | null;
  defaultDestination?: string;
}) {
  const router = useRouter();
  const [code, setCode] = React.useState("");
  const [status, setStatus] = React.useState<Status>("idle");
  const [error, setError] = React.useState<string | null>(null);
  const { remaining, isDone, restart } = useCountdown(60);

  async function handleVerify(value: string) {
    if (!email) return;
    setStatus("verifying");
    const { error: verifyError } = await emailOtp.verifyEmail({ email, otp: value });

    if (verifyError) {
      setStatus("invalid");
      setError(
        verifyError.code === "TOO_MANY_ATTEMPTS"
          ? "Too many attempts — request a new code."
          : "That code doesn't look right — please try again.",
      );
      return;
    }

    const isOwnerInvitation = token && invitationType === "PLATFORM_OWNER";

    if (token && !isOwnerInvitation) {
      // Best-effort: the real account/session already exists at this point via
      // Better Auth. If marking the invitation ACCEPTED fails (e.g. a
      // duplicate tab beat this one to it), the user can still proceed —
      // the invitation record is bookkeeping, not the source of authorization.
      await api.post(`/api/invitations/${encodeURIComponent(token)}/accept`).catch(() => undefined);
    }
    // Owner invitations are deliberately NOT marked accepted here — that
    // only happens atomically with organization + membership creation
    // during the hotel setup step next.

    setStatus("success");
    setTimeout(() => {
      // A TENANT_MEMBER invite already has its OrganizationMembership by
      // now (created inside the accept call above) — straight to the
      // dashboard, not the "set up your hotel" wizard, which is only for a
      // brand-new organization.
      const destination = isOwnerInvitation
        ? `/onboarding?token=${encodeURIComponent(token)}`
        : invitationType === "TENANT_MEMBER"
          ? "/dashboard"
          : defaultDestination;
      router.push(destination);
      router.refresh();
    }, 700);
  }

  async function handleResend() {
    if (!isDone || !email) return;
    restart();
    setCode("");
    setStatus("idle");
    setError(null);
    await emailOtp.sendVerificationOtp({ email, type: "email-verification" });
  }

  if (!email) {
    return (
      <Alert variant="destructive" title="Missing email">
        We couldn&rsquo;t tell which email to verify. Please sign in or create your account again.
      </Alert>
    );
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        We sent a code to <span className="font-medium text-foreground">{email}</span>
      </p>

      <AnimatePresence mode="wait">
        {status === "success" ? (
          <motion.div
            key="success"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex flex-col items-center gap-3 py-6 text-center"
          >
            <span className="flex size-12 items-center justify-center rounded-full bg-success/10 text-success">
              <CheckCircle2 className="size-6" />
            </span>
            <p className="font-medium text-foreground">Email verified</p>
            <p className="text-sm text-muted-foreground">Taking you to Orion…</p>
          </motion.div>
        ) : (
          <motion.div
            key="form"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="space-y-5"
          >
            <OtpInput
              value={code}
              onChange={(value) => {
                setCode(value);
                if (status === "invalid") setStatus("idle");
              }}
              onComplete={handleVerify}
              invalid={status === "invalid"}
              disabled={status === "verifying"}
            />
            {status === "invalid" && error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}

            <Button
              fullWidth
              loading={status === "verifying"}
              loadingText="Verifying…"
              disabled={code.length !== 6}
              onClick={() => handleVerify(code)}
            >
              Verify email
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
      </AnimatePresence>
    </div>
  );
}
