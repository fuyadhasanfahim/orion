export type RoomStatus = "CLEAN" | "DIRTY" | "CLEANING" | "INSPECTED" | "OUT_OF_SERVICE";

export interface RoomBlock {
  id: string;
  roomId: string;
  startDate: string;
  /** Exclusive — the first day the room is bookable again. */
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
  /** Maintenance block covering today, if any. */
  activeBlock: RoomBlock | null;
  roomType: {
    id: string;
    name: string;
    capacity: number;
    basePrice: string;
  };
  createdAt: string;
  updatedAt: string;
}
