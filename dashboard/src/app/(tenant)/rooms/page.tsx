import type { Metadata } from "next";
import { getTenantContext } from "@/lib/tenant/context";
import { RoomsPageClient } from "./_components/rooms-page-client";

export const metadata: Metadata = { title: "Rooms — Orion" };

export default async function RoomsPage() {
  // Cached per request (see getTenantContext) — the tenant layout already
  // calls this once, so this is a free re-read, not a second round trip.
  // The layout guarantees a tenant exists by the time this page renders.
  const tenant = await getTenantContext();
  const access = tenant?.access ?? { mode: "TENANT" as const, role: "", permissions: [] };
  return <RoomsPageClient access={access} />;
}
