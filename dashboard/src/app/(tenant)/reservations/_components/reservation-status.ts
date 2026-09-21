import type { BadgeProps } from "@/components/ui/badge";
import type { ReservationStatus } from "./types";

export const RESERVATION_STATUS_LABEL: Record<ReservationStatus, string> = {
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  CHECKED_IN: "Checked In",
  CHECKED_OUT: "Checked Out",
  CANCELLED: "Cancelled",
  NO_SHOW: "No Show",
};

export const RESERVATION_STATUS_VARIANT: Record<ReservationStatus, NonNullable<BadgeProps["variant"]>> = {
  PENDING: "warning",
  CONFIRMED: "success",
  CHECKED_IN: "info",
  CHECKED_OUT: "neutral",
  CANCELLED: "destructive",
  NO_SHOW: "destructive",
};
