"use client";

// Nav items carry icon component references, which can't be passed as props
// from a Server Component into a Client Component (not serializable across
// that boundary). This wrapper keeps the config-with-icons entirely on the
// client side; the server layout renders it with zero props.
import { Sidebar } from "@/components/layout/sidebar";
import { NAV_ITEMS } from "./nav-config";

export function TenantSidebar() {
  return <Sidebar items={NAV_ITEMS} />;
}
