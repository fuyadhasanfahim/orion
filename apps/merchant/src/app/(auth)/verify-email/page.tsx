import type { Metadata } from "next";
import { AuthHeader } from "@orion/ui/auth/auth-header";
import { VerifyEmailForm } from "@orion/ui/auth/verify-email-form";
import { validateInvitationToken, type InvitationType } from "@/lib/invitation";

export const metadata: Metadata = { title: "Verify email — Orion" };

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; token?: string }>;
}) {
  const { email, token } = await searchParams;

  // Re-derived from the server, never trusted from the URL — decides what
  // happens after a successful OTP (plain onboarding vs. hotel setup).
  let invitationType: InvitationType | null = null;
  if (token) {
    const invitation = await validateInvitationToken(token);
    if (invitation.valid) invitationType = invitation.type;
  }

  return (
    <div>
      <AuthHeader title="Verify your email" description="Enter the 6-digit code to continue." />
      <VerifyEmailForm email={email ?? null} token={token ?? null} invitationType={invitationType} />
    </div>
  );
}
