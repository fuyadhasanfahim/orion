"use client";

// Client Component: needed so the icon-bearing nav config it hands to
// MobileSidebar never has to cross the Server->Client props boundary.
import { Building2 } from "lucide-react";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import type { SessionUser } from "@/lib/auth/session";
import type { TenantContext } from "@/lib/tenant/context";
import { MobileSidebar } from "@/components/layout/mobile-sidebar";
import { NotificationsButton } from "@/components/layout/notifications-button";
import { UserMenu } from "@/components/layout/user-menu";
import { Breadcrumb } from "./breadcrumb";
import { navForAccess } from "./nav-config";
import { PlatformViewBanner } from "./platform-view-banner";

export function Header({
  user,
  organization,
  access,
}: {
  user: SessionUser;
  organization: TenantContext["organization"];
  access: TenantContext["access"];
}) {
  return (
    <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border bg-glass-surface px-4 py-3 backdrop-blur-xl sm:px-6">
      <MobileSidebar items={navForAccess(access)} />
      {/* Real organization identity from the resolved tenant context — not
          switchable yet, just an accurate label for the current tenant. */}
      <div className="flex min-w-0 items-center gap-2 px-2">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
          <Building2 className="size-3.5" />
        </span>
        <span className="truncate text-sm font-medium text-foreground">{organization.name}</span>
      </div>
      <div className="hidden h-5 w-px bg-border sm:block" />
      <div className="hidden sm:block">
        <Breadcrumb />
      </div>
      {access.mode === "PLATFORM_VIEW" && (
        <PlatformViewBanner organizationName={organization.name} />
      )}
      <div className="ml-auto flex items-center gap-1.5">
        <NotificationsButton />
        <ThemeToggle />
        <UserMenu name={user.name} email={user.email} />
      </div>
    </header>
  );
}
