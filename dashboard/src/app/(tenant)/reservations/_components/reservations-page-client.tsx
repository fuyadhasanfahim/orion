"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { TenantContext } from "@/lib/tenant/context";
import { ReservationFormDialog } from "./reservation-form-dialog";
import { ReservationsTable } from "./reservations-table";
import { FrontDeskStatCards } from "@/app/(tenant)/_components/page-stats";
import { can } from "@/lib/tenant/access";

export function ReservationsPageClient({ access }: { access: TenantContext["access"] }) {
  const [addOpen, setAddOpen] = React.useState(false);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Reservations</h1>
          <p className="text-sm text-muted-foreground">Manage your hotel&rsquo;s bookings and stays.</p>
        </div>
        {can(access, "reservations.manage") && (
          <Button icon={<Plus />} onClick={() => setAddOpen(true)}>
            New Reservation
          </Button>
        )}
      </div>

      <FrontDeskStatCards />

      <ReservationsTable access={access} />

      <ReservationFormDialog open={addOpen} reservation={null} onOpenChange={setAddOpen} />
    </div>
  );
}
