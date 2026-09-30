import type { RoomStatus } from "../../generated/prisma/enums.js";

export interface RoomBlockItem {
    id: string;
    roomId: string;
    // YYYY-MM-DD; endDate is exclusive (the first day the room is usable again).
    startDate: string;
    endDate: string;
    reason: string;
    createdAt: string;
}

export interface RoomListItem {
    id: string;
    roomNumber: string;
    floor: number;
    roomTypeId: string;
    status: RoomStatus;
    // Maintenance block covering today (business date), if any.
    activeBlock: RoomBlockItem | null;
    roomType: {
        id: string;
        name: string;
        capacity: number;
        basePrice: string;
    };
    createdAt: string;
    updatedAt: string;
}
