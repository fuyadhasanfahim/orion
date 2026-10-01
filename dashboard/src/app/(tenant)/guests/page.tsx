import type { Metadata } from "next";
import { getTenantContext } from "@/lib/tenant/context";
import { GuestsPageClient } from "./_components/guests-page-client";

export const metadata: Metadata = { title: "Guests — Orion" };

export default async function GuestsPage() {
  const tenant = await getTenantContext();
  const access = tenant?.access ?? { mode: "TENANT" as const, role: "", permissions: [] };
  return <GuestsPageClient access={access} />;
}
