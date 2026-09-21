"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RoomFormDialog } from "./room-form-dialog";
import { RoomsTable } from "./rooms-table";

export function RoomsPageClient() {
  const [addOpen, setAddOpen] = React.useState(false);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Rooms</h1>
          <p className="text-sm text-muted-foreground">Manage your hotel&rsquo;s room inventory.</p>
        </div>
        <Button icon={<Plus />} onClick={() => setAddOpen(true)}>
          Add Room
        </Button>
      </div>

      <RoomsTable />

      <RoomFormDialog open={addOpen} room={null} onOpenChange={setAddOpen} />
    </div>
  );
}
