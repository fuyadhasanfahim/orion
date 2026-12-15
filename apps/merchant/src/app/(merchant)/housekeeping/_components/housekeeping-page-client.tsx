"use client";

import type { TenantContext } from "@/lib/tenant/context";
import { HousekeepingTable } from "./housekeeping-table";

export function HousekeepingPageClient({ access }: { access: TenantContext["access"] }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Housekeeping</h1>
        <p className="text-sm text-muted-foreground">Manage room cleaning and inspection status.</p>
      </div>

      <HousekeepingTable access={access} />
    </div>
  );
}
