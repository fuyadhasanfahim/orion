import type { Metadata } from "next";
import { getTenantContext } from "@/lib/tenant/context";
import { StaffPageClient } from "./_components/staff-page-client";

export const metadata: Metadata = { title: "Employees — Orion" };

export default async function StaffPage() {
  const tenant = await getTenantContext();
  const access = tenant?.access ?? { mode: "TENANT" as const, role: "", permissions: [] };
  return <StaffPageClient key={tenant?.organization.id} access={access} currentUserId={tenant?.user.id ?? ""} organizationId={tenant?.organization.id ?? ""} />;
}
