export type ReservationStatus =
  | "PENDING"
  | "CONFIRMED"
  | "CHECKED_IN"
  | "CHECKED_OUT"
  | "CANCELLED"
  | "NO_SHOW";

export interface GuestListItem {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  reservationCount: number;
  totalNights: number;
  lastReservationDate: string | null;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface GuestListResponse {
  data: GuestListItem[];
  pagination: PaginationMeta;
}

export interface GuestReservationHistoryItem {
  id: string;
  roomNumber: string;
  roomType: { id: string; name: string };
  checkInDate: string;
  checkOutDate: string;
  status: ReservationStatus;
  totalAmount: string;
}

export type GuestIdType = "NID" | "PASSPORT" | "DRIVING_LICENSE" | "BIRTH_CERTIFICATE" | "OTHER";

export interface GuestProfile {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  nationality: string | null;
  idType: GuestIdType | null;
  idNumber: string | null;
  dateOfBirth: string | null;
  address: string | null;
  notes: string | null;
}

export interface GuestDetailResponse {
  guest: GuestProfile;
  summary: {
    reservationCount: number;
    totalNights: number;
    lastReservationDate: string | null;
  };
  reservations: GuestReservationHistoryItem[];
}
