import type { Metadata } from "next";
import { getTenantContext } from "@/lib/tenant/context";
import { StaffPageClient } from "./_components/staff-page-client";

export const metadata: Metadata = { title: "Staff — Orion" };

export default async function StaffPage() {
  const tenant = await getTenantContext();
  const access = tenant?.access ?? { mode: "TENANT" as const, role: "", permissions: [] };
  return <StaffPageClient access={access} currentUserId={tenant?.user.id ?? ""} />;
}
