export interface RoomTypeListItem {
    id: string;
    name: string;
    description: string | null;
    capacity: number;
    basePrice: string;
    roomCount: number;
    createdAt: string;
    updatedAt: string;
}
