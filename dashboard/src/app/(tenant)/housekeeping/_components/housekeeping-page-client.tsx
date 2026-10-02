"use client";

import type { TenantContext } from "@/lib/tenant/context";
import { HousekeepingTable } from "./housekeeping-table";
import { useT } from "@/lib/i18n/provider";

export function HousekeepingPageClient({ access }: { access: TenantContext["access"] }) {
  const t = useT();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">{t("Housekeeping")}</h1>
        <p className="text-sm text-muted-foreground">{t("Manage room cleaning and inspection status.")}</p>
      </div>

      <HousekeepingTable access={access} />
    </div>
  );
}
