export interface RoomListItem {
    id: string;
    roomNumber: string;
    floor: number;
    roomTypeId: string;
    roomType: {
        id: string;
        name: string;
        capacity: number;
        basePrice: string;
    };
    createdAt: string;
    updatedAt: string;
}
