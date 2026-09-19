import type { Role } from "./types";

/**
 * Coarse capability flags per role. Frontend visibility only — the real
 * backend must always be the actual authority once it exists (see the
 * Server-First Architecture rules).
 */
export interface RoleCapabilities {
  canManageStaff: boolean;
  canManageFinance: boolean;
  canManageSettings: boolean;
  isPlatformAdmin: boolean;
}

const CAPABILITIES: Record<Role, RoleCapabilities> = {
  SUPER_ADMIN: { canManageStaff: true, canManageFinance: true, canManageSettings: true, isPlatformAdmin: true },
  OWNER: { canManageStaff: true, canManageFinance: true, canManageSettings: true, isPlatformAdmin: false },
  ADMIN: { canManageStaff: true, canManageFinance: true, canManageSettings: true, isPlatformAdmin: false },
  MANAGER: { canManageStaff: true, canManageFinance: false, canManageSettings: false, isPlatformAdmin: false },
  RECEPTIONIST: { canManageStaff: false, canManageFinance: false, canManageSettings: false, isPlatformAdmin: false },
  HOUSEKEEPER: { canManageStaff: false, canManageFinance: false, canManageSettings: false, isPlatformAdmin: false },
  ACCOUNTANT: { canManageStaff: false, canManageFinance: true, canManageSettings: false, isPlatformAdmin: false },
  MAINTENANCE: { canManageStaff: false, canManageFinance: false, canManageSettings: false, isPlatformAdmin: false },
};

export function getRoleCapabilities(role: Role): RoleCapabilities {
  return CAPABILITIES[role];
}
