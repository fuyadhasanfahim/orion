import type { TenantRole } from "../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../core/errors.js";
import {
    EDITABLE_ROLES,
    PERMISSIONS,
    PERMISSION_KEYS,
    resolvePermissions,
    roleDefault,
    type Permission,
} from "../../lib/permissions.js";

export interface PermissionCatalogEntry {
    key: Permission;
    group: string;
    label: string;
    description: string;
    requires: Permission[];
}

export interface RolePermissions {
    role: TenantRole;
    editable: boolean;
    // What the role effectively gets, and whether that's the shipped default.
    permissions: Record<Permission, { granted: boolean; isDefault: boolean }>;
}

export interface PermissionsOverview {
    catalog: PermissionCatalogEntry[];
    roles: RolePermissions[];
}

export interface MemberPermissions {
    member: { userId: string; name: string; email: string; role: TenantRole };
    editable: boolean;
    // From the role alone (before this member's overrides).
    fromRole: Permission[];
    overrides: Partial<Record<Permission, boolean>>;
    effective: Permission[];
}

const catalog: PermissionCatalogEntry[] = PERMISSIONS.map((p) => ({
    key: p.key,
    group: p.group,
    label: p.label,
    description: p.description,
    requires: [...(("requires" in p ? p.requires : []) as readonly Permission[])],
}));

async function roleOverrides(organizationId: string, role: TenantRole) {
    const rows = await prisma.rolePermission.findMany({ where: { organizationId, role } });
    return new Map(rows.map((r) => [r.permission, r.granted]));
}

function describeRole(role: TenantRole, overrides: Map<string, boolean>): RolePermissions {
    const effective = new Set(resolvePermissions(role, overrides));
    return {
        role,
        editable: role !== "OWNER",
        permissions: Object.fromEntries(
            PERMISSION_KEYS.map((key) => [
                key,
                {
                    granted: effective.has(key),
                    isDefault: effective.has(key) === roleDefault(role, key),
                },
            ]),
        ) as RolePermissions["permissions"],
    };
}

export async function getPermissionsOverview(organizationId: string): Promise<PermissionsOverview> {
    const rows = await prisma.rolePermission.findMany({ where: { organizationId } });
    const roles: TenantRole[] = ["OWNER", ...EDITABLE_ROLES];
    return {
        catalog,
        roles: roles.map((role) =>
            describeRole(
                role,
                new Map(rows.filter((r) => r.role === role).map((r) => [r.permission, r.granted])),
            ),
        ),
    };
}

// Stores only what differs from the shipped default, so "reset" is simply
// "no rows" and future catalog changes keep sensible defaults.
export async function updateRolePermissions(
    organizationId: string,
    role: (typeof EDITABLE_ROLES)[number],
    desired: Partial<Record<Permission, boolean>>,
): Promise<RolePermissions> {
    await prisma.$transaction(async (tx) => {
        for (const key of PERMISSION_KEYS) {
            const want = desired[key];
            if (want === undefined) continue;
            const where = {
                organizationId_role_permission: { organizationId, role, permission: key },
            };
            if (want === roleDefault(role, key)) {
                await tx.rolePermission.deleteMany({
                    where: { organizationId, role, permission: key },
                });
            } else {
                await tx.rolePermission.upsert({
                    where,
                    create: { organizationId, role, permission: key, granted: want },
                    update: { granted: want },
                });
            }
        }
    });
    return describeRole(role, await roleOverrides(organizationId, role));
}

export async function resetRolePermissions(
    organizationId: string,
    role: (typeof EDITABLE_ROLES)[number],
): Promise<RolePermissions> {
    await prisma.rolePermission.deleteMany({ where: { organizationId, role } });
    return describeRole(role, new Map());
}

async function findMembership(organizationId: string, userId: string) {
    const membership = await prisma.organizationMembership.findFirst({
        where: { organizationId, userId },
        include: { user: { select: { name: true, email: true } } },
    });
    if (!membership) throw new AppError(404, "Staff member not found");
    return membership;
}

export async function getMemberPermissions(
    organizationId: string,
    userId: string,
): Promise<MemberPermissions> {
    const membership = await findMembership(organizationId, userId);
    const [roleRows, memberRows] = await Promise.all([
        roleOverrides(organizationId, membership.role),
        prisma.memberPermission.findMany({ where: { membershipId: membership.id } }),
    ]);
    const memberMap = new Map(memberRows.map((r) => [r.permission, r.granted]));
    return {
        member: {
            userId,
            name: membership.user.name,
            email: membership.user.email,
            role: membership.role,
        },
        editable: membership.role !== "OWNER",
        fromRole: resolvePermissions(membership.role, roleRows),
        overrides: Object.fromEntries(
            memberRows
                .filter((r) => (PERMISSION_KEYS as string[]).includes(r.permission))
                .map((r) => [r.permission, r.granted]),
        ),
        effective: resolvePermissions(membership.role, roleRows, memberMap),
    };
}

export async function updateMemberPermissions(
    organizationId: string,
    userId: string,
    overrides: Partial<Record<Permission, boolean | null>>,
): Promise<MemberPermissions> {
    const membership = await findMembership(organizationId, userId);
    if (membership.role === "OWNER") {
        throw new AppError(409, "The owner always has every permission.");
    }
    await prisma.$transaction(async (tx) => {
        for (const key of PERMISSION_KEYS) {
            if (!(key in overrides)) continue;
            const value = overrides[key];
            if (value === null || value === undefined) {
                await tx.memberPermission.deleteMany({
                    where: { membershipId: membership.id, permission: key },
                });
            } else {
                await tx.memberPermission.upsert({
                    where: {
                        membershipId_permission: { membershipId: membership.id, permission: key },
                    },
                    create: {
                        organizationId,
                        membershipId: membership.id,
                        permission: key,
                        granted: value,
                    },
                    update: { granted: value },
                });
            }
        }
    });
    return getMemberPermissions(organizationId, userId);
}
