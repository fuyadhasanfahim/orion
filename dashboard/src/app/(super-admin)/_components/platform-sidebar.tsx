"use client";

// See (tenant)/_components/tenant-sidebar.tsx for why this wrapper exists:
// nav items carry icon component references and can't cross the
// Server->Client props boundary.
import { Sidebar } from "@/components/layout/sidebar";
import { NAV_ITEMS } from "./nav-config";

export function PlatformSidebar() {
  return <Sidebar items={NAV_ITEMS} />;
}
