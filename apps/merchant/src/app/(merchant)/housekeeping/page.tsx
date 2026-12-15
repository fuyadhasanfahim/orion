import type { Metadata } from "next";
import { getTenantContext } from "@/lib/tenant/context";
import { HousekeepingPageClient } from "./_components/housekeeping-page-client";

export const metadata: Metadata = { title: "Housekeeping — Orion" };

export default async function HousekeepingPage() {
  const tenant = await getTenantContext();
  const access = tenant?.access ?? { mode: "TENANT" as const, role: "", permissions: [] };
  return <HousekeepingPageClient access={access} />;
}
