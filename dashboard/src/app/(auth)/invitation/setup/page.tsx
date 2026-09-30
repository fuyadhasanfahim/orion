import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthHeader } from "../../_components/auth-header";
import { INVITATION_REASON_COPY } from "../_components/reason-copy";
import { SetupAccountForm } from "./_components/setup-account-form";
import { validateInvitationToken } from "@/lib/invitation";
import { Alert } from "@/components/ui/alert";
import { TENANT_ROLE_LABEL } from "@/app/(tenant)/staff/_components/staff-role";

export const metadata: Metadata = { title: "Set up your account — Orion" };

export default async function InvitationSetupPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const result = await validateInvitationToken(token);

  if (!result.valid) {
    return (
      <div>
        <AuthHeader title="Set up your account" />
        <Alert variant="destructive" title={INVITATION_REASON_COPY[result.reason].title}>
          {INVITATION_REASON_COPY[result.reason].description}
        </Alert>
      </div>
    );
  }

  // This page is only for a brand-new TENANT_MEMBER invitee — InvitationCard
  // never links here otherwise, but a directly-typed URL shouldn't silently
  // misbehave. PLATFORM_OWNER still goes through /create-account (unchanged,
  // organization onboarding is a different flow); an existing account goes
  // through /sign-in instead of a duplicate "create account" form.
  if (result.type !== "TENANT_MEMBER") {
    redirect(`/create-account?token=${encodeURIComponent(token as string)}`);
  }
  if (result.hasAccount) {
    redirect(`/sign-in?token=${encodeURIComponent(token as string)}`);
  }

  const roleLabel = result.role ? TENANT_ROLE_LABEL[result.role] : "a team member";
  const orgName = result.organizationName ?? "your organization";

  return (
    <div>
      <AuthHeader
        title="Set up your Orion account"
        description={`You're joining ${orgName} as ${roleLabel}.`}
      />
      <SetupAccountForm token={token as string} email={result.email} />
    </div>
  );
}
