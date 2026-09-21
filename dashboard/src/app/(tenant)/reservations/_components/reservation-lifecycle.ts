import type { ReservationStatus } from "./types";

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

export const LIFECYCLE_ACTION_LABEL: Record<LifecycleAction, string> = {
  confirm: "Confirm",
  "check-in": "Check in",
  "check-out": "Check out",
  cancel: "Cancel",
  "no-show": "Mark as No-show",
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
    title: "Cancel reservation?",
    description: "This will release the room for future bookings.",
  },
  "no-show": {
    title: "Mark reservation as no-show?",
    description: "This reservation will no longer block the room.",
  },
};
