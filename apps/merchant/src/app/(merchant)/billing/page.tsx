import type { Metadata } from "next";
import { getTenantContext } from "@/lib/tenant/context";
import { BillingPageClient } from "./_components/billing-page-client";

export const metadata: Metadata = { title: "Billing — Orion" };

export default async function BillingPage() {
  const tenant = await getTenantContext();
  const access = tenant?.access ?? { mode: "TENANT" as const, role: "", permissions: [] };
  return <BillingPageClient access={access} />;
}
