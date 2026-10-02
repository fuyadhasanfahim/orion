"use client";

import { GuestsTable } from "./guests-table";
import type { TenantContext } from "@/lib/tenant/context";
import { can } from "@/lib/tenant/access";
import { GuestStatCards } from "@/app/(tenant)/_components/page-stats";
import { useT } from "@/lib/i18n/provider";

export function GuestsPageClient({ access }: { access: TenantContext["access"] }) {
  const t = useT();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">{t("Guests")}</h1>
        <p className="text-sm text-muted-foreground">
          Manage your hotel&rsquo;s guests and reservation history.
        </p>
      </div>

      <GuestStatCards />

      <GuestsTable canEdit={can(access, "reservations.manage")} />
    </div>
  );
}
