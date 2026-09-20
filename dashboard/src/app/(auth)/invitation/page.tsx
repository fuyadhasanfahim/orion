import type { Metadata } from "next";
import { AuthHeader } from "../_components/auth-header";
import { InvitationCard } from "./_components/invitation-card";
import { getInvitationByToken } from "@/lib/invitation";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Invitation — Orion" };

export default async function InvitationPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const invitation = await getInvitationByToken(token);

  return (
    <div>
      <AuthHeader
        title="Your invitation"
        description="Orion is invitation-only. Review the details below to continue."
      />
      {invitation ? (
        <InvitationCard invitation={invitation} token={token as string} />
      ) : (
        <Alert variant="destructive" title="Invalid invitation link">
          This invitation link is missing or no longer valid. Ask your hotel administrator to send a new
          one.
        </Alert>
      )}
    </div>
  );
}
