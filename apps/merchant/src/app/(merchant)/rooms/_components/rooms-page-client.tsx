"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { Button } from "@orion/ui/button";
import { useUrlFilters } from "@orion/ui/pagination";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@orion/ui/tabs";
import type { TenantContext } from "@/lib/tenant/context";
import { RoomFormDialog } from "./room-form-dialog";
import { RoomsTable } from "./rooms-table";
import { RoomStatCards } from "@/app/(merchant)/_components/page-stats";
import { can } from "@/lib/tenant/access";
import { RoomTypesTable } from "../../room-types/_components/room-types-table";
import { RoomTypeFormDialog } from "../../room-types/_components/room-type-form-dialog";

export function RoomsPageClient({ access }: { access: TenantContext["access"] }) {
  const { params, setParams } = useUrlFilters();
  const view = params.get("view") === "types" ? "types" : "rooms";
  const canManage = can(access, "rooms.manage");
  const [addOpen, setAddOpen] = React.useState(false);
  const [addTypeOpen, setAddTypeOpen] = React.useState(false);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Rooms</h1>
          <p className="text-sm text-muted-foreground">Manage your hotel&rsquo;s room inventory.</p>
        </div>
        {canManage && (
          <Button icon={<Plus />} onClick={() => view === "types" ? setAddTypeOpen(true) : setAddOpen(true)}>
            {view === "types" ? "Add Room Type" : "Add Room"}
          </Button>
        )}
      </div>

      <Tabs value={view} onValueChange={(next) => setParams({ view: next === "types" ? next : null })}>
        <TabsList aria-label="Room inventory view">
          <TabsTrigger value="rooms">Rooms</TabsTrigger>
          <TabsTrigger value="types">Room Types</TabsTrigger>
        </TabsList>
        <TabsContent value="rooms" className="mt-4 space-y-6">
          <RoomStatCards />
          <RoomsTable access={access} />
        </TabsContent>
        <TabsContent value="types" className="mt-4">
          <RoomTypesTable canManage={canManage} />
        </TabsContent>
      </Tabs>

      <RoomFormDialog open={addOpen} room={null} onOpenChange={setAddOpen} />
      <RoomTypeFormDialog open={addTypeOpen} roomType={null} onOpenChange={setAddTypeOpen} />
    </div>
  );
}
