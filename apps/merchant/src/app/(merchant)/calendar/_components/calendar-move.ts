import { isRoomReadyForCheckIn } from "../../reservations/_components/reservation-lifecycle";
import type { ReservationStatus, RoomStatus } from "../../reservations/_components/types";

export interface CalendarRoom {
  id: string;
  roomNumber: string;
  floor: number;
  status: RoomStatus;
  roomType: { id: string; name: string };
}

export interface CalendarStay {
  id: string;
  roomId: string;
  guestName: string;
  status: ReservationStatus;
  checkInDate: string;
  checkOutDate: string;
}

export interface CalendarBlock {
  id: string;
  roomId: string;
  startDate: string;
  endDate: string;
  reason: string;
}

export interface CalendarData {
  from: string;
  to: string;
  rooms: CalendarRoom[];
  stays: CalendarStay[];
  blocks: CalendarBlock[];
}

export interface CalendarMove {
  stay: CalendarStay;
  roomId: string;
  checkInDate: string;
}

const DAY_MS = 86_400_000;

export function addCalendarDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

export function canMoveStay(stay: Pick<CalendarStay, "status">): boolean {
  return stay.status === "PENDING" || stay.status === "CONFIRMED" || stay.status === "CHECKED_IN";
}

export function moveCheckOut(stay: CalendarStay, checkInDate: string): string {
  const nights = (Date.parse(stay.checkOutDate) - Date.parse(stay.checkInDate)) / DAY_MS;
  return addCalendarDays(checkInDate, nights);
}

export function roomMoveIssue(stay: CalendarStay, room: CalendarRoom, from: string, to: string, data: CalendarData) {
  if (!canMoveStay(stay)) return "This stay is closed.";
  if (room.id === stay.roomId && from === stay.checkInDate) return "Choose a different room or date.";
  if (room.status === "OUT_OF_SERVICE") return "This room is out of service.";
  if (stay.status === "CHECKED_IN" && !isRoomReadyForCheckIn(room.status)) {
    return "This room must be clean or inspected before moving the guest.";
  }

  const clash = data.stays.some((other) =>
    other.id !== stay.id &&
    other.roomId === room.id &&
    canMoveStay(other) &&
    ((stay.status === "CHECKED_IN" && other.status === "CHECKED_IN") ||
      (other.checkInDate < to && other.checkOutDate > from)),
  );
  if (clash) return "This room is already booked for these dates.";

  const maintenance = data.blocks.some((block) =>
    block.roomId === room.id && block.startDate < to && block.endDate > from,
  );
  return maintenance ? "This room has scheduled maintenance during the stay." : null;
}
