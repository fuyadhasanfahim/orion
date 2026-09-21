import type { Metadata } from "next";
import { InvitationsPageClient } from "./_components/invitations-page-client";

export const metadata: Metadata = { title: "Invitations — Orion Admin" };

export default function PlatformInvitationsPage() {
  return <InvitationsPageClient />;
}
