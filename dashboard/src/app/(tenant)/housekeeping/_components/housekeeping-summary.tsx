import { BedDouble, CheckCircle2, Sparkles, Trash2, Wrench, type LucideIcon } from "lucide-react";
import { StatCard } from "@/components/ui/stat-card";
import { ROOM_STATUS_LABEL } from "@/app/(tenant)/rooms/_components/room-status";
import type { HousekeepingRoomItem, RoomStatus } from "./types";

const SUMMARY: { status: RoomStatus; icon: LucideIcon; tone: "warning" | "info" | "success" | "accent" | "destructive" }[] = [
  { status: "DIRTY", icon: Trash2, tone: "warning" },
  { status: "CLEANING", icon: Sparkles, tone: "info" },
  { status: "INSPECTED", icon: CheckCircle2, tone: "accent" },
  { status: "CLEAN", icon: BedDouble, tone: "success" },
  { status: "OUT_OF_SERVICE", icon: Wrench, tone: "destructive" },
];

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
      {SUMMARY.map(({ status, icon, tone }, index) => (
        <StatCard
          key={status}
          index={index}
          icon={icon}
          tone={tone}
          label={ROOM_STATUS_LABEL[status]}
          value={counts[status]}
        />
      ))}
    </div>
  );
}
