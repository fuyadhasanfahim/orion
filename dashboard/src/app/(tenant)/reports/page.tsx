import type { Metadata } from "next";
import { getTenantContext } from "@/lib/tenant/context";
import { ReportsPageClient } from "./_components/reports-page-client";

export const metadata: Metadata = { title: "Reports — Orion" };

export default async function ReportsPage() {
  const tenant = await getTenantContext();
  const access = tenant?.access ?? { mode: "TENANT" as const, role: "", permissions: [] };
  return <ReportsPageClient access={access} />;
}
