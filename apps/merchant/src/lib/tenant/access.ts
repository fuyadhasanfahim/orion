import type { TenantContext } from "./context";

// Mirrors the server's mutation-role gates exactly (see
// require-tenant-context.ts: requireTenantMutationAccess /
// requireReservationMutationAccess) — used only to decide whether the UI
// should *offer* a control at all. The server remains the authoritative
// check on every request; this never grants anything the backend wouldn't.
export function hasTenantRole(
  access: TenantContext["access"],
  roles: readonly string[],
): boolean {
  return access.mode === "TENANT" && roles.includes(access.role);
}

// Permission keys (server/src/lib/permissions.ts). UI hint only — the server
// enforces the same key on every request.
export type Permission =
  | "reservations.manage"
  | "rooms.view"
  | "rooms.manage"
  | "rooms.status"
  | "rates.manage"
  | "tasks.manage"
  | "billing.view"
  | "billing.manage"
  | "billing.void"
  | "billing.discount"
  | "billing.discount_override"
  | "reports.view"
  | "staff.invite"
  | "staff.manage"
  | "leave.apply_for_others"
  | "leave.approve"
  | "settings.manage"
  | "payroll.view"
  | "payroll.manage"
  | "payroll.approve"
  | "payroll.pay"
  | "accounting.view"
  | "accounting.manage";

export function can(access: { permissions?: readonly string[] }, permission: Permission): boolean {
  return access.permissions?.includes(permission) ?? false;
}

export function isOwner(access: TenantContext["access"]): boolean {
  return access.mode === "TENANT" && access.role === "OWNER";
}
