import { z } from "zod";
import { EDITABLE_ROLES, PERMISSION_KEYS, type Permission } from "../../lib/permissions.js";

const permissionKey = z.enum(PERMISSION_KEYS as [Permission, ...Permission[]]);

export const roleParamSchema = z.object({ role: z.enum(EDITABLE_ROLES) });
export const memberParamSchema = z.object({ userId: z.string().min(1) });

// The full desired state for one role.
export const updateRolePermissionsSchema = z.object({
    permissions: z.record(permissionKey, z.boolean()),
});

// Per-member overrides: true/false force it, null = follow the role.
export const updateMemberPermissionsSchema = z.object({
    overrides: z.record(permissionKey, z.boolean().nullable()),
});
