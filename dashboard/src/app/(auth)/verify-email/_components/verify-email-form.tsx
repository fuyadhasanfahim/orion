"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { OtpInput } from "@/components/ui/otp-input";
import { Alert } from "@/components/ui/alert";
import { useCountdown } from "@/hooks/use-countdown";
import { mockSendOtp, mockVerifyOtp, useMockSession } from "@/lib/mock-auth";

type Status = "idle" | "verifying" | "invalid" | "success";

export function VerifyEmailForm() {
  const router = useRouter();
  const email = useMockSession()?.user.email ?? null;
  const [code, setCode] = React.useState("");
  const [status, setStatus] = React.useState<Status>("idle");
  const { remaining, isDone, restart } = useCountdown(60);

  async function handleVerify(value: string) {
    setStatus("verifying");
    const ok = await mockVerifyOtp(value);
    if (ok) {
      setStatus("success");
      setTimeout(() => {
        router.push("/onboarding");
        router.refresh();
      }, 700);
    } else {
      setStatus("invalid");
    }
  }

  async function handleResend() {
    if (!isDone) return;
    restart();
    setCode("");
    setStatus("idle");
    await mockSendOtp(email ?? "");
  }

  return (
    <div className="space-y-6">
      <Alert variant="info" title="Development mode">
        No email was sent. Enter any 6 digits to continue.
      </Alert>

      {email && (
        <p className="text-sm text-muted-foreground">
          We sent a code to <span className="font-medium text-foreground">{email}</span>
        </p>
      )}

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
            <p className="text-sm text-muted-foreground">Taking you to onboarding…</p>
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
            {status === "invalid" && (
              <p role="alert" className="text-sm text-destructive">
                That code doesn&rsquo;t look right — please try again.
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
