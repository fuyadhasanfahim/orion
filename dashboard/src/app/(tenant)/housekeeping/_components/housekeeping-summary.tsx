import { Card } from "@/components/ui/card";
import { ROOM_STATUS_LABEL } from "@/app/(tenant)/rooms/_components/room-status";
import type { HousekeepingRoomItem, RoomStatus } from "./types";

const SUMMARY_STATUSES: RoomStatus[] = ["DIRTY", "CLEANING", "INSPECTED", "CLEAN", "OUT_OF_SERVICE"];

export function HousekeepingSummary({ rooms }: { rooms: HousekeepingRoomItem[] }) {
  const counts = rooms.reduce(
    (acc, item) => {
      acc[item.room.status] += 1;
      return acc;
    },
    { CLEAN: 0, DIRTY: 0, CLEANING: 0, INSPECTED: 0, OUT_OF_SERVICE: 0 } as Record<RoomStatus, number>,
  );

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {SUMMARY_STATUSES.map((status) => (
        <Card key={status} className="p-4">
          <p className="text-sm text-muted-foreground">{ROOM_STATUS_LABEL[status]}</p>
          <p className="text-2xl font-semibold tracking-tight text-foreground">{counts[status]}</p>
        </Card>
      ))}
    </div>
  );
}
