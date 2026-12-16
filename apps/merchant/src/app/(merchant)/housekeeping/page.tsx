import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { can } from "@/lib/tenant/access";
import { getTenantContext } from "@/lib/tenant/context";
import { HousekeepingPageClient } from "./_components/housekeeping-page-client";

export const metadata: Metadata = { title: "Housekeeping — Orion" };

export default async function HousekeepingPage() {
  const tenant = await getTenantContext();
  if (!tenant || !can(tenant.access, "rooms.view")) redirect("/dashboard");
  return <HousekeepingPageClient access={tenant.access} />;
}
