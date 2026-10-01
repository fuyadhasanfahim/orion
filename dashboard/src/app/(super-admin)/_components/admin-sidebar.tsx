"use client";

// See (tenant)/_components/tenant-sidebar.tsx for why this wrapper exists:
// nav items carry icon component references and can't cross the
// Server->Client props boundary.
import { Sidebar } from "@/components/layout/sidebar";
import { SidebarUser } from "@/components/layout/sidebar-user";
import { NAV_ITEMS } from "./nav-config";

export function AdminSidebar({ user }: { user: { name: string; email: string } }) {
  return (
    <Sidebar items={NAV_ITEMS} brand="Orion Admin" footer={<SidebarUser name={user.name} email={user.email} profileHref="/admin/profile" />} />
  );
}
