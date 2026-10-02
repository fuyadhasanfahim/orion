import { msg } from "@/lib/i18n/translate";
import type { BadgeProps } from "@/components/ui/badge";
import type { RoomStatus } from "./types";

export const ROOM_STATUS_LABEL: Record<RoomStatus, string> = {
  CLEAN: msg("Clean"),
  DIRTY: msg("Dirty"),
  CLEANING: msg("Cleaning"),
  INSPECTED: msg("Inspected"),
  OUT_OF_SERVICE: msg("Out of service"),
};

export const ROOM_STATUS_VARIANT: Record<RoomStatus, NonNullable<BadgeProps["variant"]>> = {
  CLEAN: "success",
  DIRTY: "warning",
  CLEANING: "info",
  INSPECTED: "success",
  OUT_OF_SERVICE: "destructive",
};

// Mirrors the server's transition matrix (room.service.ts) so the status
// action only ever offers a next status the backend will actually accept —
// the backend remains the authoritative check.
export const ROOM_STATUS_TRANSITIONS: Record<RoomStatus, RoomStatus[]> = {
  CLEAN: ["DIRTY", "OUT_OF_SERVICE", "INSPECTED"],
  DIRTY: ["CLEANING", "OUT_OF_SERVICE"],
  CLEANING: ["CLEAN", "DIRTY", "OUT_OF_SERVICE", "INSPECTED"],
  INSPECTED: ["CLEAN", "DIRTY", "OUT_OF_SERVICE"],
  OUT_OF_SERVICE: ["CLEAN", "DIRTY"],
};
