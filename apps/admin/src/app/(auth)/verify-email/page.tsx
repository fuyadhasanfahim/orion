import type { Metadata } from "next";
import { AuthHeader } from "@orion/ui/auth/auth-header";
import { VerifyEmailForm } from "@orion/ui/auth/verify-email-form";

export const metadata: Metadata = { title: "Verify email — Orion Admin" };

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>;
}) {
  const { email } = await searchParams;

  return (
    <div>
      <AuthHeader title="Verify your email" description="Enter the 6-digit code to continue." />
      <VerifyEmailForm email={email ?? null} defaultDestination="/admin" />
    </div>
  );
}
