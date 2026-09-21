export type RoomStatus = "CLEAN" | "DIRTY" | "CLEANING" | "INSPECTED" | "OUT_OF_SERVICE";

export interface RoomListItem {
  id: string;
  roomNumber: string;
  floor: number;
  roomTypeId: string;
  status: RoomStatus;
  roomType: {
    id: string;
    name: string;
    capacity: number;
    basePrice: string;
  };
  createdAt: string;
  updatedAt: string;
}
