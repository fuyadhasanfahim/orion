"use client";

// Nav items carry icon component references, which can't be passed as props
// from a Server Component into a Client Component (not serializable across
// that boundary). This wrapper keeps the config-with-icons entirely on the
// client side; the server layout renders it with zero props.
import { Sidebar } from "@orion/ui/layout/sidebar";
import type { TenantContext } from "@/lib/tenant/context";
import { useTenantNav } from "./nav-config";

export function TenantSidebar({
  access,
  notificationScope,
}: {
  access: TenantContext["access"];
  notificationScope: string;
}) {
  const items = useTenantNav(access, notificationScope);
  return <Sidebar items={items} />;
}
