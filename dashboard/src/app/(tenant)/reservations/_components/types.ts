export type ReservationStatus =
  | "PENDING"
  | "CONFIRMED"
  | "CHECKED_IN"
  | "CHECKED_OUT"
  | "CANCELLED"
  | "NO_SHOW";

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
  roomStatus: RoomStatus;
  roomType: { id: string; name: string };
  guest: GuestSummary;
  guestName: string;
  guestEmail: string | null;
  guestPhone: string;
  checkInDate: string;
  checkOutDate: string;
  totalNights: number;
  /** Room type base price when booked; what each night costs is nightlyRates. */
  nightlyRate: string;
  nightlyRates: string[];
  ratePlan: { id: string; name: string } | null;
  group: { id: string; name: string } | null;
  totalAmount: string;
  status: ReservationStatus;
  createdAt: string;
}

export interface ReservationDetail extends ReservationListItem {
  notes: string | null;
  updatedAt: string;
}

export type RoomStatus = "CLEAN" | "DIRTY" | "CLEANING" | "INSPECTED" | "OUT_OF_SERVICE";

export interface RoomOption {
  id: string;
  roomNumber: string;
  floor: number;
  roomTypeId: string;
  status: RoomStatus;
  roomType: { id: string; name: string; capacity: number; basePrice: string };
}
