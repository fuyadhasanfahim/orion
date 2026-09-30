import type { ReservationStatus, RoomStatus } from "../../generated/prisma/enums.js";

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
    // Current housekeeping state of the booked room — lets the UI flag a
    // CONFIRMED reservation whose room isn't ready for check-in yet.
    roomStatus: RoomStatus;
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
