import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { can } from "@/lib/tenant/access";
import { getTenantContext } from "@/lib/tenant/context";
import { AttendanceDirectory } from "./_components/attendance-directory";

export const metadata: Metadata = { title: "Attendance — Orion" };

export default async function AttendancePage() {
  const tenant = await getTenantContext();
  if (!tenant || tenant.access.mode !== "TENANT" || !can(tenant.access, "staff.manage")) redirect("/staff");

  return <AttendanceDirectory key={tenant.organization.id} organizationId={tenant.organization.id} />;
}
