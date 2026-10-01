import type { Metadata } from "next";
import { getTenantContext } from "@/lib/tenant/context";
import { RatePlansPageClient } from "./_components/rate-plans-page-client";

export const metadata: Metadata = { title: "Rate Plans — Orion" };

export default async function RatePlansPage() {
  const tenant = await getTenantContext();
  const access = tenant?.access ?? { mode: "TENANT" as const, role: "", permissions: [] };
  return <RatePlansPageClient access={access} />;
}
