"use client";

// Keep the icon-bearing navigation config on the client.
import { Sidebar } from "@orion/ui/layout/sidebar";
import { NAV_ITEMS } from "./nav-config";

export function AdminSidebar() {
  return <Sidebar items={NAV_ITEMS} brand="Orion Admin" />;
}
