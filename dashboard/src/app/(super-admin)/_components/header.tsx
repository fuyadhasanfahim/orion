"use client";

// Client Component: needed so the icon-bearing nav config it hands to
// MobileSidebar never has to cross the Server->Client props boundary.
import type { SessionUser } from "@/lib/auth/session";
import { MobileSidebar } from "@/components/layout/mobile-sidebar";
import { NotificationsButton } from "@/components/layout/notifications-button";
import { SidebarUser } from "@/components/layout/sidebar-user";
import { NAV_ITEMS } from "./nav-config";
import { AdminBreadcrumb } from "./admin-breadcrumb";

export function AdminHeader({ user }: { user: SessionUser }) {
  return (
    <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border bg-glass-surface px-4 py-3 backdrop-blur-xl sm:px-6">
      <MobileSidebar
        items={NAV_ITEMS}
        brand="Orion Admin"
        footer={<SidebarUser name={user.name} email={user.email} profileHref="/admin/profile" />}
      />
      <AdminBreadcrumb />
      <div className="ml-auto flex items-center gap-1.5">
        <NotificationsButton endpoint="/api/platform/notifications" />
      </div>
    </header>
  );
}
