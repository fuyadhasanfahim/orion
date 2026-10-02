"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { TenantContext } from "@/lib/tenant/context";
import { RoomFormDialog } from "./room-form-dialog";
import { RoomsTable } from "./rooms-table";
import { RoomStatCards } from "@/app/(tenant)/_components/page-stats";
import { can } from "@/lib/tenant/access";
import { useT } from "@/lib/i18n/provider";

export function RoomsPageClient({ access }: { access: TenantContext["access"] }) {
  const t = useT();
  const [addOpen, setAddOpen] = React.useState(false);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">{t("Rooms")}</h1>
          <p className="text-sm text-muted-foreground">{t("Manage your hotel’s room inventory.")}</p>
        </div>
        {can(access, "rooms.manage") && (
          <Button icon={<Plus />} onClick={() => setAddOpen(true)}>
            {t("Add Room")}
          </Button>
        )}
      </div>

      <RoomStatCards />

      <RoomsTable access={access} />

      <RoomFormDialog open={addOpen} room={null} onOpenChange={setAddOpen} />
    </div>
  );
}
