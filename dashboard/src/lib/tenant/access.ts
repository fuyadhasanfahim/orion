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
