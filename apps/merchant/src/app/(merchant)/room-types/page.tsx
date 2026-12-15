import type { Metadata } from "next";
import { getTenantContext } from "@/lib/tenant/context";
import { RoomTypesPageClient } from "./_components/room-types-page-client";

export const metadata: Metadata = { title: "Room Types — Orion" };

export default async function RoomTypesPage() {
  const tenant = await getTenantContext();
  const access = tenant?.access ?? { mode: "TENANT" as const, role: "", permissions: [] };
  return <RoomTypesPageClient access={access} />;
}
