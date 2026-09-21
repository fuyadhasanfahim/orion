import type { RoomStatus } from "../../generated/prisma/enums.js";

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
