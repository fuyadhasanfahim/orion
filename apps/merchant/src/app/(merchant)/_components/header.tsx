"use client";

// Client Component: needed so the icon-bearing nav config it hands to
// MobileSidebar never has to cross the Server->Client props boundary.
import { Building2 } from "lucide-react";
import type { SessionUser } from "@orion/shared/auth/session";
import type { TenantContext } from "@/lib/tenant/context";
import { canReadBilling } from "@orion/shared/billing";
import { MobileSidebar } from "@orion/ui/layout/mobile-sidebar";
import { NotificationsButton } from "@orion/ui/layout/notifications-button";
import { AccountMenu } from "@orion/ui/layout/account-menu";
import { CheckInButton } from "./check-in-button";
import { Breadcrumb } from "./breadcrumb";
import { navForAccess } from "./nav-config";
import { PlatformViewBanner } from "./platform-view-banner";
import { HotelSwitcher } from "./hotel-switcher";

export function Header({
  user,
  organization,
  access,
  hotels,
}: {
  user: SessionUser;
  organization: TenantContext["organization"];
  access: TenantContext["access"];
  hotels: TenantContext["hotels"];
}) {
  return (
    <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border bg-surface px-4 py-3 sm:px-6">
      <MobileSidebar items={navForAccess(access)} />
      {/* The resolved tenant; a switcher when the user works at several hotels. */}
      {hotels.length > 1 ? (
        <HotelSwitcher current={organization} hotels={hotels} />
      ) : (
        <div className="flex min-w-0 items-center gap-2 px-2">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
            <Building2 className="size-3.5" />
          </span>
          <span className="truncate text-sm font-medium text-foreground">{organization.name}</span>
        </div>
      )}
      <div className="hidden h-5 w-px bg-border sm:block" />
      <div className="hidden sm:block">
        <Breadcrumb />
      </div>
      {access.mode === "PLATFORM_VIEW" && (
        <PlatformViewBanner organizationName={organization.name} />
      )}
      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        {access.mode === "TENANT" && <CheckInButton organizationId={organization.id} userId={user.id} />}
        <NotificationsButton />
        <AccountMenu
          name={user.name}
          email={user.email}
          billingHref={canReadBilling(access) ? "/billing" : undefined}
          settingsHref="/settings"
        />
      </div>
    </header>
  );
}
