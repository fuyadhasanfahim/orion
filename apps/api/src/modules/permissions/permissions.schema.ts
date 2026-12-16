import { z } from "zod";
import { EDITABLE_ROLES, PERMISSION_KEYS, type Permission } from "../../lib/permissions.js";

const permissionKey = z.enum(PERMISSION_KEYS as [Permission, ...Permission[]]);

export const roleParamSchema = z.object({ role: z.enum(EDITABLE_ROLES) });
export const memberParamSchema = z.object({ userId: z.string().min(1) });

// Omit a permission to keep its setting or send null to restore its default.
export const updateRolePermissionsSchema = z.object({
    permissions: z.partialRecord(permissionKey, z.boolean().nullable()),
});

// Per-member overrides: true/false force it, null = follow the role.
export const updateMemberPermissionsSchema = z.object({
    overrides: z.partialRecord(permissionKey, z.boolean().nullable()),
});
