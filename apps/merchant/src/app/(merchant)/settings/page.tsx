import type { Metadata } from "next";
import { getTenantContext } from "@/lib/tenant/context";
import { SettingsPageClient } from "./_components/settings-page-client";

export const metadata: Metadata = { title: "Settings — Orion" };

export default async function SettingsPage() {
  const tenant = await getTenantContext();
  const access = tenant?.access ?? { mode: "TENANT" as const, role: "", permissions: [] };
  return <SettingsPageClient access={access} />;
}
