import type { Metadata } from "next";
import { getTenantContext } from "@/lib/tenant/context";
import { InvitationsPageClient } from "./_components/invitations-page-client";

export const metadata: Metadata = { title: "Invitations — Orion" };

export default async function InvitationsPage() {
  const tenant = await getTenantContext();
  const access = tenant?.access ?? { mode: "TENANT" as const, role: "", permissions: [] };
  return <InvitationsPageClient access={access} />;
}
