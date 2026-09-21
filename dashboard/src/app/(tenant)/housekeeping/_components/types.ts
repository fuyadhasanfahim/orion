import type { RoomStatus } from "@/app/(tenant)/rooms/_components/types";

export type { RoomStatus };

export interface HousekeepingRoomItem {
  room: {
    id: string;
    roomNumber: string;
    floor: number;
    status: RoomStatus;
    roomType: { id: string; name: string };
  };
  occupancy: { occupied: boolean };
}
