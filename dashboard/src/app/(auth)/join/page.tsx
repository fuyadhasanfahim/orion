import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthHeader } from "../_components/auth-header";
import { INVITATION_REASON_COPY } from "../invitation/_components/reason-copy";
import { validateInvitationToken } from "@/lib/invitation";
import { Alert } from "@/components/ui/alert";
import { JoinHotelCard } from "./join-hotel-card";

export const metadata: Metadata = { title: "Join a hotel — Orion" };

// A signed-in user opening an invitation link (see proxy.ts): accept it as
// the current account — e.g. a receptionist who also works at a sister hotel.
export default async function JoinPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const result = await validateInvitationToken(token);
  // A new hotel's owner sets it up through onboarding, which takes the token.
  if (result.valid && result.type === "PLATFORM_OWNER") redirect(`/onboarding?token=${encodeURIComponent(token!)}`);

  return (
    <div>
      <AuthHeader title="Join a hotel" description="Accept the invitation with the account you're signed in to." />
      {result.valid ? (
        <JoinHotelCard
          token={token!}
          email={result.email}
          organizationName={result.organizationName}
          role={result.role}
        />
      ) : (
        <Alert variant="destructive" title={INVITATION_REASON_COPY[result.reason].title}>
          {INVITATION_REASON_COPY[result.reason].description}
        </Alert>
      )}
    </div>
  );
}
