import type { ReservationStatus } from "../../generated/prisma/enums.js";

export interface GuestSummary {
    id: string;
    name: string;
    phone: string;
    email: string | null;
}

export interface ReservationListItem {
    id: string;
    roomId: string;
    roomNumber: string;
    roomType: { id: string; name: string };
    guest: GuestSummary;
    guestName: string;
    guestEmail: string | null;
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
