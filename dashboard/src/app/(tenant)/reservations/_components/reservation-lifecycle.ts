import { msg } from "@/lib/i18n/translate";
import type { ReservationStatus, RoomStatus } from "./types";

// Server is authoritative on the actual transitions (see
// transitionReservationStatus in reservation.service.ts); this only decides
// which actions are worth *offering* for the current status. Shared by the
// inline table status control (reservation-status-control.tsx).
export type LifecycleAction = "confirm" | "check-in" | "check-out" | "cancel" | "no-show";

export const LIFECYCLE_ACTIONS_BY_STATUS: Record<ReservationStatus, LifecycleAction[]> = {
  PENDING: ["confirm", "cancel", "no-show"],
  CONFIRMED: ["check-in", "cancel", "no-show"],
  CHECKED_IN: ["check-out"],
  CHECKED_OUT: [],
  CANCELLED: [],
  NO_SHOW: [],
};

// Mirrors READY_FOR_CHECK_IN in reservation.service.ts — the server refuses
// check-in into any other room state; this just lets the UI say so upfront.
const ROOM_READY_FOR_CHECK_IN: ReadonlySet<RoomStatus> = new Set(["CLEAN", "INSPECTED"]);

export function isRoomReadyForCheckIn(status: RoomStatus): boolean {
  return ROOM_READY_FOR_CHECK_IN.has(status);
}

export const LIFECYCLE_ACTION_LABEL: Record<LifecycleAction, string> = {
  confirm: msg("Confirm"),
  "check-in": msg("Check in"),
  "check-out": msg("Check out"),
  cancel: msg("Cancel"),
  "no-show": msg("Mark as No-show"),
};

// Business-significant actions get a confirmation step; simple forward
// progress (confirm/check-in/check-out) executes immediately.
export const DESTRUCTIVE_LIFECYCLE_ACTIONS: ReadonlySet<LifecycleAction> = new Set([
  "cancel",
  "no-show",
]);

export const LIFECYCLE_CONFIRM_COPY: Partial<
  Record<LifecycleAction, { title: string; description: string }>
> = {
  cancel: {
    title: msg("Cancel reservation?"),
    description: msg("This will release the room for future bookings."),
  },
  "no-show": {
    title: msg("Mark reservation as no-show?"),
    description: msg("This reservation will no longer block the room."),
  },
};
