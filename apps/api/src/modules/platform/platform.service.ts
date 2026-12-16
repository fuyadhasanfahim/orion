import { randomUUID, createHash } from "node:crypto";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../core/errors.js";
import { getPlatformSettings } from "../../lib/platform-settings.js";
import { normalizeBangladeshPhone } from "../../lib/phone.js";
import { sendInvitation } from "../invitations/invitation.service.js";
import { linkEmployeeAccount } from "../employees/employee.service.js";
import type { CreateOrganizationInput } from "./platform.schema.js";
import type {
    OrganizationDetail,
    OrganizationListItem,
    OwnerInvitationListItem,
    PlatformSummary,
} from "./platform.types.js";

function hashToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
}

export function slugify(name: string): string {
    const base = name
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
    const suffix = randomUUID().slice(0, 6);
    return `${base || "hotel"}-${suffix}`;
}

export async function sendOwnerInvitation(email: string, invitedBy: string): Promise<void> {
    await sendInvitation(email, invitedBy, "PLATFORM_OWNER");
}

export async function listOwnerInvitations(): Promise<OwnerInvitationListItem[]> {
    const invitations = await prisma.invitation.findMany({
        where: { type: "PLATFORM_OWNER" },
        orderBy: { createdAt: "desc" },
    });

    const inviterIds = [
        ...new Set(invitations.map((i) => i.invitedBy).filter((id): id is string => Boolean(id))),
    ];
    const inviters = inviterIds.length
        ? await prisma.user.findMany({
              where: { id: { in: inviterIds } },
              select: { id: true, name: true, email: true },
          })
        : [];
    const inviterById = new Map(inviters.map((u) => [u.id, u]));

    return invitations.map((invitation) => {
        const inviter = invitation.invitedBy ? inviterById.get(invitation.invitedBy) : undefined;
        return {
            id: invitation.id,
            email: invitation.email,
            status: invitation.status,
            invitedByName: inviter?.name ?? null,
            invitedByEmail: inviter?.email ?? null,
            expiresAt: invitation.expiresAt.toISOString(),
            acceptedAt: invitation.acceptedAt?.toISOString() ?? null,
            createdAt: invitation.createdAt.toISOString(),
        };
    });
}

async function findPendingOwnerInvitation(invitationId: string) {
    const invitation = await prisma.invitation.findUnique({ where: { id: invitationId } });
    if (!invitation || invitation.type !== "PLATFORM_OWNER") {
        throw new AppError(404, "Invitation not found");
    }
    return invitation;
}

export async function editOwnerInvitation(
    invitationId: string,
    newEmail: string,
    invitedBy: string,
): Promise<void> {
    const invitation = await findPendingOwnerInvitation(invitationId);
    if (invitation.status !== "PENDING") {
        throw new AppError(400, "Only a pending invitation can be edited");
    }
    if (invitation.email === newEmail) {
        throw new AppError(400, "Enter a different email address");
    }

    // The old row's token was minted for the old email — sendInvitation below
    // only auto-revokes PENDING rows for the *new* email, so this one needs
    // an explicit, race-safe revoke (mirrors the double-accept guard above).
    const revoked = await prisma.invitation.updateMany({
        where: { id: invitation.id, status: "PENDING" },
        data: { status: "REVOKED" },
    });
    if (revoked.count === 0) {
        throw new AppError(400, "This invitation is no longer pending");
    }

    await sendOwnerInvitation(newEmail, invitedBy);
}

export async function reinviteOwner(invitationId: string, invitedBy: string): Promise<void> {
    const invitation = await findPendingOwnerInvitation(invitationId);
    if (invitation.status === "ACCEPTED") {
        throw new AppError(400, "This invitation has already been accepted");
    }

    // sendInvitation already revokes any existing PENDING row for this email
    // and mints a fresh token — the exact "safe replace" behavior re-invite
    // needs, so there's nothing invitation-specific left to do here.
    await sendOwnerInvitation(invitation.email, invitedBy);
}

export async function createOrganizationForInvitedOwner(
    userId: string,
    userEmail: string,
    input: CreateOrganizationInput,
): Promise<{ organizationId: string }> {
    const invitation = await prisma.invitation.findUnique({
        where: { tokenHash: hashToken(input.token) },
    });

    if (!invitation || invitation.type !== "PLATFORM_OWNER") {
        throw new AppError(400, "This invitation is no longer valid");
    }
    if (invitation.status !== "PENDING" || invitation.expiresAt < new Date()) {
        throw new AppError(400, "This invitation is no longer valid");
    }
    if (invitation.email !== userEmail) {
        throw new AppError(400, "This invitation was issued for a different email address");
    }

    const { trialDays } = await getPlatformSettings();
    const organizationId = await prisma.$transaction(async (tx) => {
        const organization = await tx.organization.create({
            data: {
                name: input.name,
                slug: slugify(input.name),
                city: input.city,
                address: input.address,
                phone: input.phone ? normalizeBangladeshPhone(input.phone) : null,
                // Every new hotel starts on a free trial (length: Platform Settings).
                currentPeriodEnd: new Date(Date.now() + trialDays * 86_400_000),
            },
        });

        const membership = await tx.organizationMembership.create({
            data: { organizationId: organization.id, userId, role: "OWNER" },
            include: { user: { select: { name: true, email: true } } },
        });
        await linkEmployeeAccount(tx, membership, membership.user);

        // Guard against a double-accept race: only flips PENDING -> ACCEPTED
        // once. If this loses the race, the whole transaction rolls back —
        // no orphaned organization or membership is left behind.
        const result = await tx.invitation.updateMany({
            where: { id: invitation.id, status: "PENDING" },
            data: { status: "ACCEPTED", acceptedAt: new Date() },
        });
        if (result.count === 0) {
            throw new AppError(400, "This invitation has already been used");
        }

        return organization.id;
    });

    return { organizationId };
}

// The one OWNER membership an organization has today (Step 4B does not
// implement TENANT_MEMBER, so "owner" here is unambiguous).
const OWNER_INCLUDE = {
    memberships: {
        where: { role: "OWNER" as const },
        take: 1,
        include: { user: { select: { id: true, name: true, email: true } } },
    },
    _count: { select: { memberships: true } },
};

function toOwnerSummary(
    memberships: { user: { id: string; name: string; email: string } }[],
): { id: string; name: string; email: string } | null {
    return memberships[0]?.user ?? null;
}

export async function listOrganizations(): Promise<OrganizationListItem[]> {
    const organizations = await prisma.organization.findMany({
        orderBy: { createdAt: "desc" },
        include: OWNER_INCLUDE,
    });

    return organizations.map((organization) => ({
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        city: organization.city,
        country: organization.country,
        currency: organization.currency,
        timezone: organization.timezone,
        createdAt: organization.createdAt.toISOString(),
        updatedAt: organization.updatedAt.toISOString(),
        owner: toOwnerSummary(organization.memberships),
        memberCount: organization._count.memberships,
    }));
}

export async function getOrganizationDetail(organizationId: string): Promise<OrganizationDetail> {
    const organization = await prisma.organization.findUnique({
        where: { id: organizationId },
        include: OWNER_INCLUDE,
    });

    if (!organization) {
        throw new AppError(404, "Organization not found");
    }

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
            createdAt: organization.createdAt.toISOString(),
            updatedAt: organization.updatedAt.toISOString(),
        },
        owner: toOwnerSummary(organization.memberships),
        memberCount: organization._count.memberships,
    };
}

export async function getPlatformSummary(): Promise<PlatformSummary> {
    const [totalOrganizations, pendingInvitations, totalUsers] = await Promise.all([
        prisma.organization.count(),
        prisma.invitation.count({ where: { type: "PLATFORM_OWNER", status: "PENDING" } }),
        prisma.user.count(),
    ]);

    return { totalOrganizations, pendingInvitations, totalUsers };
}

export async function assertOrganizationExists(organizationId: string): Promise<void> {
    const organization = await prisma.organization.findUnique({
        where: { id: organizationId },
        select: { id: true },
    });
    if (!organization) {
        throw new AppError(404, "Organization not found");
    }
}
