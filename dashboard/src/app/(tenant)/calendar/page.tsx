import type { Metadata } from "next";
import { getTenantContext } from "@/lib/tenant/context";
import { CalendarPageClient } from "./_components/calendar-page-client";

export const metadata: Metadata = { title: "Availability — Orion" };

export default async function CalendarPage() {
  const tenant = await getTenantContext();
  const access = tenant?.access ?? { mode: "TENANT" as const, role: "", permissions: [] };
  return <CalendarPageClient access={access} />;
}
