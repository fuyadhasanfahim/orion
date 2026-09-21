"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RoomTypeFormDialog } from "./room-type-form-dialog";
import { RoomTypesTable } from "./room-types-table";

export function RoomTypesPageClient() {
  const [addOpen, setAddOpen] = React.useState(false);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Room Types</h1>
          <p className="text-sm text-muted-foreground">
            Define the room categories and pricing used by your hotel.
          </p>
        </div>
        <Button icon={<Plus />} onClick={() => setAddOpen(true)}>
          Add Room Type
        </Button>
      </div>

      <RoomTypesTable />

      <RoomTypeFormDialog open={addOpen} roomType={null} onOpenChange={setAddOpen} />
    </div>
  );
}
