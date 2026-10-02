"use client";

import * as React from "react";
import { Plus, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { TenantContext } from "@/lib/tenant/context";
import { ReservationFormDialog } from "./reservation-form-dialog";
import { ReservationsTable } from "./reservations-table";
import { GroupBookingDialog } from "./group-booking-dialog";
import { FrontDeskStatCards } from "@/app/(tenant)/_components/page-stats";
import { can } from "@/lib/tenant/access";
import { useT } from "@/lib/i18n/provider";

export function ReservationsPageClient({ access }: { access: TenantContext["access"] }) {
  const t = useT();
  const [addOpen, setAddOpen] = React.useState(false);
  const [groupOpen, setGroupOpen] = React.useState(false);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">{t("Reservations")}</h1>
          <p className="text-sm text-muted-foreground">{t("Manage your hotel’s bookings and stays.")}</p>
        </div>
        {can(access, "reservations.manage") && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" icon={<UsersRound />} onClick={() => setGroupOpen(true)}>
              {t("Group Booking")}
            </Button>
            <Button icon={<Plus />} onClick={() => setAddOpen(true)}>
              {t("New Reservation")}
            </Button>
          </div>
        )}
      </div>

      <FrontDeskStatCards />

      <ReservationsTable access={access} />

      <ReservationFormDialog open={addOpen} reservation={null} onOpenChange={setAddOpen} />
      <GroupBookingDialog open={groupOpen} onOpenChange={setGroupOpen} />
    </div>
  );
}
