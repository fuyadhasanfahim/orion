import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../core/errors.js";
import type { TenantContext } from "./tenant.types.js";
import {
    platformViewPermissions,
    resolvePermissions,
    type Permission,
} from "../../lib/permissions.js";
import type { TenantRole } from "../../generated/prisma/enums.js";

// The hotel's stored overrides applied on top of the role defaults.
export async function loadMemberPermissions(
    organizationId: string,
    membershipId: string,
    role: TenantRole,
): Promise<Permission[]> {
    if (role === "OWNER") return resolvePermissions(role);
    const [roleRows, memberRows] = await Promise.all([
        prisma.rolePermission.findMany({ where: { organizationId, role } }),
        prisma.memberPermission.findMany({ where: { membershipId } }),
    ]);
    return resolvePermissions(
        role,
        new Map(roleRows.map((r) => [r.permission, r.granted])),
        new Map(memberRows.map((r) => [r.permission, r.granted])),
    );
}

// The one place that resolves "which organization does this authenticated
// user belong to." Every tenant-scoped route (rooms, reservations, guests,
// ...) should eventually gate through this rather than trusting a
// client-supplied organizationId.
async function findMembership(userId: string) {
    // orderBy is a placeholder tie-breaker for the not-yet-supported case of
    // a user in multiple organizations — today every user has at most one.
    const membership = await prisma.organizationMembership.findFirst({
        where: { userId },
        include: { organization: true },
        orderBy: { createdAt: "asc" },
    });

    if (!membership) {
        throw new AppError(403, "No organization membership found for this account");
    }
    if (!membership.organization) {
        throw new AppError(404, "Tenant organization not found");
    }

    return membership;
}

export async function getTenantMembership(
    userId: string,
): Promise<{ organizationId: string; role: string }> {
    const membership = await findMembership(userId);
    return { organizationId: membership.organizationId, role: membership.role };
}

export interface GetTenantContextParams {
    userId: string;
    userName: string;
    userEmail: string;
    platformRole: string;
    // Only ever set for a validated SUPER_ADMIN session (see
    // readPlatformViewOrganizationId) — never a client-supplied value.
    viewOrganizationId: string | null;
}

export async function getTenantContext(params: GetTenantContextParams): Promise<TenantContext> {
    const { userId, userName, userEmail, platformRole, viewOrganizationId } = params;
    const user = { id: userId, name: userName, email: userEmail };

    // Super Admin: organization access comes only from a validated
    // platform-view context, never from OrganizationMembership. This never
    // grants OWNER — the access mode stays PLATFORM_VIEW/SUPER_ADMIN.
    if (platformRole === "SUPER_ADMIN") {
        if (!viewOrganizationId) {
            throw new AppError(403, "No organization selected for viewing");
        }
        const organization = await prisma.organization.findUnique({
            where: { id: viewOrganizationId },
        });
        if (!organization) {
            throw new AppError(404, "The viewed organization no longer exists");
        }
        return {
            user,
            organization: {
                id: organization.id,
                name: organization.name,
                slug: organization.slug,
                country: organization.country,
                currency: organization.currency,
                timezone: organization.timezone,
                city: organization.city,
                address: organization.address,
            },
            access: {
                mode: "PLATFORM_VIEW",
                role: "SUPER_ADMIN",
                permissions: platformViewPermissions(),
            },
        };
    }

    const membership = await findMembership(userId);
    const organization = membership.organization;

    return {
        user,
        organization: {
            id: organization.id,
            name: organization.name,
            slug: organization.slug,
            country: organization.country,
            currency: organization.currency,
            timezone: organization.timezone,
            city: organization.city,
            address: organization.address,
        },
        access: {
            mode: "TENANT",
            role: membership.role,
            permissions: await loadMemberPermissions(
                organization.id,
                membership.id,
                membership.role,
            ),
        },
    };
}
