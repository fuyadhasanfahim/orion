"use client";

import * as React from "react";
import { Plus, UsersRound } from "lucide-react";
import { Button } from "@orion/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@orion/ui/tabs";
import { useUrlFilters } from "@orion/ui/pagination";
import type { TenantContext } from "@/lib/tenant/context";
import { CalendarPageClient } from "../../calendar/_components/calendar-page-client";
import { ReservationFormDialog } from "./reservation-form-dialog";
import { ReservationsTable } from "./reservations-table";
import { GroupBookingDialog } from "./group-booking-dialog";
import { FrontDeskStatCards } from "@/app/(merchant)/_components/page-stats";
import { can } from "@/lib/tenant/access";

export function ReservationsPageClient({ access }: { access: TenantContext["access"] }) {
  const { params, setParams } = useUrlFilters();
  const canViewRooms = can(access, "rooms.view");
  const view = canViewRooms && params.get("view") === "calendar" ? "calendar" : "list";
  const [creation, setCreation] = React.useState<{
    prefill?: React.ComponentProps<typeof ReservationFormDialog>["prefill"];
  } | null>(null);
  const [groupOpen, setGroupOpen] = React.useState(false);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Reservations</h1>
          <p className="text-sm text-muted-foreground">Manage your hotel&rsquo;s bookings and stays.</p>
        </div>
        {can(access, "reservations.manage") && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" icon={<UsersRound />} onClick={() => setGroupOpen(true)}>
              Group Booking
            </Button>
            <Button icon={<Plus />} onClick={() => setCreation({})}>
              New Reservation
            </Button>
          </div>
        )}
      </div>

      <Tabs value={view} onValueChange={(next) => setParams({ view: next === "calendar" ? next : null })}>
        {canViewRooms && (
          <TabsList aria-label="Reservation view">
            <TabsTrigger value="list">List</TabsTrigger>
            <TabsTrigger value="calendar">Calendar</TabsTrigger>
          </TabsList>
        )}
        <TabsContent value="list" className="mt-4 space-y-6">
          <FrontDeskStatCards />
          <ReservationsTable access={access} />
        </TabsContent>
        <TabsContent value="calendar" className="mt-4">
          <CalendarPageClient access={access} onBook={(prefill) => setCreation({ prefill })} />
        </TabsContent>
      </Tabs>

      <ReservationFormDialog
        open={creation !== null}
        reservation={null}
        prefill={creation?.prefill}
        onOpenChange={(open) => !open && setCreation(null)}
      />
      <GroupBookingDialog open={groupOpen} onOpenChange={setGroupOpen} />
    </div>
  );
}
