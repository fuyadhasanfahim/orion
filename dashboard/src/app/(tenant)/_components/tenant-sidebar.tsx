"use client";

// Nav items carry icon component references, which can't be passed as props
// from a Server Component into a Client Component (not serializable across
// that boundary). This wrapper keeps the config-with-icons entirely on the
// client side; the server layout renders it with zero props.
import { Sidebar } from "@/components/layout/sidebar";
import type { TenantContext } from "@/lib/tenant/context";
import { SidebarUser } from "@/components/layout/sidebar-user";
import { navForAccess } from "./nav-config";

export function TenantSidebar({
  access,
  user,
}: {
  access: TenantContext["access"];
  user: { name: string; email: string };
}) {
  return (
    <Sidebar
      items={navForAccess(access)}
      footer={<SidebarUser name={user.name} email={user.email} settingsHref="/settings" />}
    />
  );
}
