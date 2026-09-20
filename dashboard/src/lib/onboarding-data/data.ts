import type { Role } from "./types";

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: "Super Admin",
  OWNER: "Owner",
  ADMIN: "Admin",
  MANAGER: "Manager",
  RECEPTIONIST: "Receptionist",
  HOUSEKEEPER: "Housekeeper",
  ACCOUNTANT: "Accountant",
  MAINTENANCE: "Maintenance",
};

/**
 * Orion currently only serves the Bangladesh market. Country, currency and
 * timezone are derived from this rather than collected in onboarding —
 * centralized here so nothing else has to hardcode them.
 */
export const MARKET_COUNTRY = "Bangladesh";
export const MARKET_CURRENCY = "BDT";
export const MARKET_TIMEZONE = "Asia/Dhaka";

/** Major Bangladesh cities/districts offered in the onboarding city picker. */
export const BANGLADESH_CITIES = [
  "Dhaka",
  "Chittagong",
  "Khulna",
  "Rajshahi",
  "Sylhet",
  "Barishal",
  "Rangpur",
  "Mymensingh",
  "Comilla",
  "Narayanganj",
  "Gazipur",
  "Jessore",
  "Cox's Bazar",
  "Bogura",
  "Dinajpur",
] as const;

export const TEAM_SIZES = ["1–10", "11–50", "51–200", "200+"] as const;

export const STAFF_ROLES: Role[] = [
  "ADMIN",
  "MANAGER",
  "RECEPTIONIST",
  "HOUSEKEEPER",
  "ACCOUNTANT",
  "MAINTENANCE",
];
