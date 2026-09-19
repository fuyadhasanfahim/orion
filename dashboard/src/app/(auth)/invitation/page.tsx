import type { Metadata } from "next";
import { AuthHeader } from "../_components/auth-header";
import { InvitationCard } from "./_components/invitation-card";
import { MOCK_INVITATION } from "@/lib/mock-auth";

export const metadata: Metadata = { title: "Invitation — Orion" };

export default function InvitationPage() {
  return (
    <div>
      <AuthHeader
        title="Your invitation"
        description="Orion is invitation-only. Review the details below to continue."
      />
      <InvitationCard invitation={MOCK_INVITATION} />
    </div>
  );
}
