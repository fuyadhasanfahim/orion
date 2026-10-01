"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Building2, ShieldCheck } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { TenantContext } from "@/lib/tenant/context";
import { isOwner } from "@/lib/tenant/access";
import { HotelSettingsForm } from "./hotel-settings-form";
import { PermissionsPanel } from "./permissions-panel";

type Tab = "hotel" | "permissions";

export function SettingsPageClient({ access }: { access: TenantContext["access"] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // Permissions are owner-only (server: requireOwner); others never see the tab.
  const showPermissions = isOwner(access);
  const tab: Tab = showPermissions && searchParams.get("tab") === "permissions" ? "permissions" : "hotel";

  function setTab(next: string) {
    router.replace(next === "permissions" ? `${pathname}?tab=permissions` : pathname, { scroll: false });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Settings</h1>
        <p className="text-sm text-muted-foreground">Hotel profile, taxes, front-desk times, and who can do what.</p>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="hotel">
            <Building2 className="size-4" /> Hotel
          </TabsTrigger>
          {showPermissions && (
            <TabsTrigger value="permissions">
              <ShieldCheck className="size-4" /> Permissions
            </TabsTrigger>
          )}
        </TabsList>
        <TabsContent value="hotel" className="mt-4">
          <HotelSettingsForm access={access} />
        </TabsContent>
        {showPermissions && (
          <TabsContent value="permissions" className="mt-4">
            <PermissionsPanel />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
