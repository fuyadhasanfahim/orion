import type { Metadata } from "next";
import Link from "next/link";
import { AuthHeader } from "@orion/ui/auth/auth-header";
import { SignInForm } from "@orion/ui/auth/sign-in-form";
import { validateInvitationToken, type InvitationType } from "@/lib/invitation";
import { getPublicConfig } from "@/lib/public-config";

export const metadata: Metadata = { title: "Sign in — Orion" };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  // Re-derived from the server, never trusted from the URL — same pattern
  // as verify-email/page.tsx. Lets an existing account accept a staff
  // invitation by signing in instead of hitting a dead end at create-account.
  let invitationType: InvitationType | null = null;
  if (token) {
    const invitation = await validateInvitationToken(token);
    if (invitation.valid) invitationType = invitation.type;
  }
  const config = await getPublicConfig();

  return (
    <div>
      <AuthHeader
        title="Welcome back"
        description="Sign in to manage your hotel operations."
      />
      <SignInForm token={token ?? null} invitationType={invitationType} />
      <p className="mt-6 text-center text-sm text-muted-foreground">
        {config.allowSelfSignup ? (
          <>
            New hotel?{" "}
            <Link href="/create-account" className="font-medium text-accent hover:underline">
              Start a {config.trialDays}-day free trial
            </Link>
          </>
        ) : (
          "New to Orion? Hotels join by invitation — ask Orion to invite you."
        )}
      </p>
    </div>
  );
}
