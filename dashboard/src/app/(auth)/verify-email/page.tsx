import type { Metadata } from "next";
import { AuthHeader } from "../_components/auth-header";
import { VerifyEmailForm } from "./_components/verify-email-form";

export const metadata: Metadata = { title: "Verify email — Orion" };

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; token?: string }>;
}) {
  const { email, token } = await searchParams;
  return (
    <div>
      <AuthHeader title="Verify your email" description="Enter the 6-digit code to continue." />
      <VerifyEmailForm email={email ?? null} token={token ?? null} />
    </div>
  );
}
