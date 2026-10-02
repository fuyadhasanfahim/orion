import { msg } from "@/lib/i18n/translate";
import type { BadgeProps } from "@/components/ui/badge";
import type { ReservationStatus } from "./types";

export const RESERVATION_STATUS_LABEL: Record<ReservationStatus, string> = {
  PENDING: msg("Pending"),
  CONFIRMED: msg("Confirmed"),
  CHECKED_IN: msg("Checked In"),
  CHECKED_OUT: msg("Checked Out"),
  CANCELLED: msg("Cancelled"),
  NO_SHOW: msg("No Show"),
};

export const RESERVATION_STATUS_VARIANT: Record<ReservationStatus, NonNullable<BadgeProps["variant"]>> = {
  PENDING: "warning",
  CONFIRMED: "success",
  CHECKED_IN: "info",
  CHECKED_OUT: "neutral",
  CANCELLED: "destructive",
  NO_SHOW: "destructive",
};
