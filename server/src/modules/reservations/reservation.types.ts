import type { ReservationStatus } from "../../generated/prisma/enums.js";

export interface ReservationListItem {
    id: string;
    roomId: string;
    roomNumber: string;
    roomType: { id: string; name: string };
    guestName: string;
    guestEmail: string;
    guestPhone: string;
    checkInDate: string;
    checkOutDate: string;
    totalNights: number;
    nightlyRate: string;
    totalAmount: string;
    status: ReservationStatus;
    createdAt: string;
}

export interface ReservationDetail extends ReservationListItem {
    notes: string | null;
    updatedAt: string;
}
