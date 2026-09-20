import type { Metadata } from "next";
import { AuthHeader } from "../_components/auth-header";
import { InvitationCard } from "./_components/invitation-card";
import { validateInvitationToken } from "@/lib/invitation";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Invitation — Orion" };

const REASON_COPY: Record<string, { title: string; description: string }> = {
  invalid: {
    title: "Invalid invitation link",
    description: "This invitation link is missing or no longer valid. Ask your hotel administrator to send a new one.",
  },
  expired: {
    title: "This invitation has expired",
    description: "Ask your hotel administrator to send a new invitation.",
  },
  revoked: {
    title: "This invitation was revoked",
    description: "Ask your hotel administrator to send a new invitation.",
  },
  accepted: {
    title: "This invitation was already accepted",
    description: "Sign in to your existing account instead.",
  },
};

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
        />
      ) : (
        <Alert variant="destructive" title={REASON_COPY[result.reason].title}>
          {REASON_COPY[result.reason].description}
        </Alert>
      )}
    </div>
  );
}
