import type { Metadata } from "next";
import { getTenantContext } from "@/lib/tenant/context";
import { TasksPageClient } from "./_components/tasks-page-client";

export const metadata: Metadata = { title: "Maintenance — Orion" };

export default async function TasksPage() {
  const tenant = await getTenantContext();
  const access = tenant?.access ?? { mode: "TENANT" as const, role: "", permissions: [] };
  return <TasksPageClient access={access} userId={tenant?.user.id ?? ""} />;
}
