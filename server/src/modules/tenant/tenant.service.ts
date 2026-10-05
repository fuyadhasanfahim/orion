import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../core/errors.js";
import type { TenantContext } from "./tenant.types.js";
import {
    platformViewPermissions,
    resolvePermissions,
    type Permission,
} from "../../lib/permissions.js";
import type { TenantRole } from "../../generated/prisma/enums.js";
import type { Organization } from "../../generated/prisma/client.js";
import { getPlatformSettings } from "../../lib/platform-settings.js";
import { subscriptionState } from "../../lib/subscription.js";

// The organization fields every tenant response carries, plus its live
// subscription state and the platform notices.
async function organizationContext(organization: Organization) {
    const settings = await getPlatformSettings();
    return {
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
        subscription: subscriptionState(organization, settings),
        onboarded: organization.onboardedAt !== null,
        platform: {
            announcement: settings.announcement,
            supportPhone: settings.supportPhone,
            supportEmail: settings.supportEmail,
        },
    };
}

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
// user belong to." Every tenant-scoped route gates through this rather than
// trusting a client-supplied organizationId. A user may belong to several
// hotels: the active-hotel preference picks one of *their* memberships,
// otherwise the oldest wins.
async function findMembership(userId: string, preferredOrganizationId: string | null) {
    const memberships = await prisma.organizationMembership.findMany({
        where: { userId },
        include: { organization: true },
        orderBy: { createdAt: "asc" },
    });
    const membership =
        memberships.find((m) => m.organizationId === preferredOrganizationId) ?? memberships[0];
    if (!membership) {
        throw new AppError(403, "No organization membership found for this account");
    }
    return {
        membership,
        hotels: memberships.map((m) => ({
            id: m.organizationId,
            name: m.organization.name,
            role: m.role,
        })),
    };
}

export interface GetTenantContextParams {
    userId: string;
    userName: string;
    userEmail: string;
    platformRole: string;
    // Only ever set for a validated SUPER_ADMIN session (see
    // readPlatformViewOrganizationId) — never a client-supplied value.
    viewOrganizationId: string | null;
    // Staff: the hotel they last switched to (signed cookie); a preference
    // only — it must match one of their memberships.
    activeOrganizationId?: string | null;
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
            ...(await organizationContext(organization)),
            access: {
                mode: "PLATFORM_VIEW",
                role: "SUPER_ADMIN",
                permissions: platformViewPermissions(),
            },
            hotels: [],
        };
    }

    const { membership, hotels } = await findMembership(
        userId,
        params.activeOrganizationId ?? null,
    );
    const organization = membership.organization;

    return {
        user,
        ...(await organizationContext(organization)),
        access: {
            mode: "TENANT",
            role: membership.role,
            permissions: await loadMemberPermissions(
                organization.id,
                membership.id,
                membership.role,
            ),
        },
        hotels,
    };
}
