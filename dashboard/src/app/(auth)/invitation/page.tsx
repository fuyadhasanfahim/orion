import type { Metadata } from "next";
import { AuthHeader } from "../_components/auth-header";
import { InvitationCard } from "./_components/invitation-card";
import { INVITATION_REASON_COPY } from "./_components/reason-copy";
import { validateInvitationToken } from "@/lib/invitation";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Invitation — Orion" };

export default async function InvitationPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const result = await validateInvitationToken(token);

  return (
    <div>
      <AuthHeader
        title="Your invitation"
        description="Orion is invitation-only. Review the details below to continue."
      />
      {result.valid ? (
        <InvitationCard
          email={result.email}
          expiresAt={result.expiresAt}
          token={token as string}
          type={result.type}
          hasAccount={result.hasAccount}
          role={result.role}
          organizationName={result.organizationName}
        />
      ) : (
        <Alert variant="destructive" title={INVITATION_REASON_COPY[result.reason].title}>
          {INVITATION_REASON_COPY[result.reason].description}
        </Alert>
      )}
    </div>
  );
}
