import type { Metadata } from "next";
import { AuthHeader } from "../_components/auth-header";
import { CreateAccountForm } from "./_components/create-account-form";
import { getInvitationByToken } from "@/lib/invitation";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Create account — Orion" };

export default async function CreateAccountPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const invitation = await getInvitationByToken(token);

  if (!invitation) {
    return (
      <Alert variant="destructive" title="Invalid invitation link">
        This invitation link is missing or no longer valid. Ask your hotel administrator to send a new
        one.
      </Alert>
    );
  }

  return (
    <div>
      <AuthHeader
        title="Create your account"
        description={`Joining ${invitation.organizationName} on Orion.`}
      />
      <CreateAccountForm invitedEmail={invitation.email} />
    </div>
  );
}
