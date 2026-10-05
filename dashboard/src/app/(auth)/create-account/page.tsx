import type { Metadata } from "next";
import { AuthHeader } from "../_components/auth-header";
import { CreateAccountForm } from "./_components/create-account-form";
import { validateInvitationToken } from "@/lib/invitation";
import { Alert } from "@/components/ui/alert";
import { getPublicConfig } from "@/lib/public-config";
import Link from "next/link";

export const metadata: Metadata = { title: "Create account — Orion" };

export default async function CreateAccountPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  // No invitation: self-serve sign-up for a free-trial hotel, when open.
  if (!token) {
    const config = await getPublicConfig();
    if (!config.allowSelfSignup) {
      return (
        <Alert variant="info" title="Orion is invitation-only right now">
          Ask Orion for an invitation to set up your hotel
          {config.supportPhone ? ` — call ${config.supportPhone}` : ""}
          {config.supportEmail ? ` or email ${config.supportEmail}` : ""}. Already have an account?{" "}
          <Link href="/sign-in" className="font-medium underline">
            Sign in
          </Link>
          .
        </Alert>
      );
    }
    return (
      <div>
        <AuthHeader
          title={`Start your ${config.trialDays}-day free trial`}
          description="Create your account, verify your email, and set up your hotel. No payment needed to start."
        />
        <CreateAccountForm />
        <p className="mt-6 text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link href="/sign-in" className="font-medium text-accent hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    );
  }

  const invitation = await validateInvitationToken(token);

  if (!invitation.valid) {
    return (
      <Alert variant="destructive" title="Invalid invitation link">
        This invitation link is missing or no longer valid. Ask your hotel administrator to send a new
        one.
      </Alert>
    );
  }

  const description =
    invitation.type === "PLATFORM_OWNER"
      ? "You're creating your hotel owner account on Orion."
      : invitation.organizationName
        ? `You're joining ${invitation.organizationName} on Orion.`
        : "You're joining Orion.";

  return (
    <div>
      <AuthHeader title="Create your account" description={description} />
      <CreateAccountForm invitedEmail={invitation.email} token={token as string} />
    </div>
  );
}
