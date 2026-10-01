import type { GuestIdType } from "./types";

export const GUEST_ID_TYPE_LABEL: Record<GuestIdType, string> = {
  NID: "National ID (NID)",
  PASSPORT: "Passport",
  DRIVING_LICENSE: "Driving licence",
  BIRTH_CERTIFICATE: "Birth certificate",
  OTHER: "Other",
};
