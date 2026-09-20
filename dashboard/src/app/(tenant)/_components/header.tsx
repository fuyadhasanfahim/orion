"use client";

// Client Component: needed so the icon-bearing nav config it hands to
// MobileSidebar never has to cross the Server->Client props boundary.
import { ThemeToggle } from "@/components/ui/theme-toggle";
import type { SessionUser } from "@/lib/auth/session";
import { MobileSidebar } from "@/components/layout/mobile-sidebar";
import { NotificationsButton } from "@/components/layout/notifications-button";
import { UserMenu } from "@/components/layout/user-menu";
import { Breadcrumb } from "./breadcrumb";
import { NAV_ITEMS } from "./nav-config";

export function Header({ user }: { user: SessionUser }) {
  return (
    <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border bg-glass-surface px-4 py-3 backdrop-blur-xl sm:px-6">
      <MobileSidebar items={NAV_ITEMS} />
      <div className="hidden sm:block">
        <Breadcrumb />
      </div>
      <div className="ml-auto flex items-center gap-1.5">
        <NotificationsButton />
        <ThemeToggle />
        <UserMenu name={user.name} email={user.email} />
      </div>
    </header>
  );
}
