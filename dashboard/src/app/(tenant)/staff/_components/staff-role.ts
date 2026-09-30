import type { TenantRole } from "./types";

// UI-only display mapping — the backend always returns the canonical
// TenantRole enum value (OrganizationMembership.role).
export const TENANT_ROLE_LABEL: Record<TenantRole, string> = {
  OWNER: "Owner",
  ADMIN: "Admin",
  MANAGER: "Manager",
  RECEPTIONIST: "Receptionist",
  HOUSEKEEPER: "Housekeeper",
  ACCOUNTANT: "Accountant",
  MAINTENANCE: "Maintenance",
};
