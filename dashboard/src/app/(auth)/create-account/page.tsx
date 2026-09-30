import type { Metadata } from "next";
import { AuthHeader } from "../_components/auth-header";
import { CreateAccountForm } from "./_components/create-account-form";
import { validateInvitationToken } from "@/lib/invitation";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Create account — Orion" };

export default async function CreateAccountPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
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
