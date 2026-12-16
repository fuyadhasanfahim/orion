import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTenantContext } from "@/lib/tenant/context";
import { isOwner } from "@/lib/tenant/access";
import { PermissionsPanel } from "./_components/permissions-panel";

export const metadata: Metadata = { title: "Roles and permissions — Orion" };

export default async function RolesAccessPage() {
  const tenant = await getTenantContext();
  if (!tenant || !isOwner(tenant.access)) redirect("/settings");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Roles and permissions</h1>
        <p className="text-sm text-muted-foreground">Manage role permissions and exceptions for individual staff members.</p>
      </div>
      <PermissionsPanel />
    </div>
  );
}
