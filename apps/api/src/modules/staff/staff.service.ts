import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../core/errors.js";
import {
    sendInvitation,
    deriveInvitationStatus,
    staffInvitationUrl,
    resendInvitationToken,
    revokeInvitationById,
    deleteInvitationById,
} from "../invitations/invitation.service.js";
import { syncCheckInPeriod } from "../employees/check-in.service.js";
import type {
    InvitationStatusFilter,
    InviteStaffInput,
    StaffInvitationListQuery,
    StaffListQuery,
} from "./staff.schema.js";
import type { UpdateStaffRoleInput } from "./staff.schema.js";
import type {
    StaffDetail,
    StaffInvitationListItem,
    StaffInvitationListResult,
    StaffInvitationSummary,
    StaffListItem,
    StaffListResult,
} from "./staff.types.js";

const WITH_USER = {
    user: { select: { id: true, name: true, email: true } },
};

type MembershipWithUser = Prisma.OrganizationMembershipGetPayload<{ include: typeof WITH_USER }>;

function toListItem(membership: MembershipWithUser): StaffListItem {
    return {
        id: membership.user.id,
        name: membership.user.name,
        email: membership.user.email,
        role: membership.role,
    };
}

function buildSearchFilter(search: string | undefined): Prisma.OrganizationMembershipWhereInput {
    if (!search) return {};
    return {
        user: {
            OR: [
                { name: { contains: search, mode: "insensitive" } },
                { email: { contains: search, mode: "insensitive" } },
            ],
        },
    };
}

// The canonical membership: a Staff member is a User connected to this
// Organization through OrganizationMembership — never a separate model, and
// never platformRole. A Super Admin who hasn't been added as a member here
// simply has no row to match, so they never show up as tenant staff.
export async function listStaff(
    organizationId: string,
    query: StaffListQuery,
): Promise<StaffListResult> {
    const { search, page, pageSize } = query;
    const where: Prisma.OrganizationMembershipWhereInput = {
        organizationId,
        ...buildSearchFilter(search),
    };

    const [total, memberships] = await Promise.all([
        prisma.organizationMembership.count({ where }),
        prisma.organizationMembership.findMany({
            where,
            include: WITH_USER,
            orderBy: [{ user: { name: "asc" } }, { id: "asc" }],
            skip: (page - 1) * pageSize,
            take: pageSize,
        }),
    ]);

    return {
        data: memberships.map(toListItem),
        pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    };
}

export async function getStaff(organizationId: string, userId: string): Promise<StaffDetail> {
    const membership = await prisma.organizationMembership.findFirst({
        where: { organizationId, userId },
        include: WITH_USER,
    });
    if (!membership) throw new AppError(404, "Staff member not found");
    return toListItem(membership);
}

// Only OWNER/ADMIN reach this (requireStaffInvitationAccess). organizationId
// and invitedBy are the server-trusted tenant context / session, never the
// request body — see staff.controller.ts.
export async function inviteStaffMember(
    organizationId: string,
    invitedBy: string,
    input: InviteStaffInput,
): Promise<void> {
    const organization = await prisma.organization.findUnique({
        where: { id: organizationId },
        select: { name: true },
    });
    if (!organization) throw new AppError(404, "Organization not found");

    // Reject outright if this email already has a membership here — the
    // invitation flow only ever creates a NEW membership, never silently
    // reuses or upgrades an existing one.
    const existingUser = await prisma.user.findUnique({
        where: { email: input.email },
        select: { id: true },
    });
    if (existingUser) {
        const existingMembership = await prisma.organizationMembership.findUnique({
            where: {
                userId_organizationId: { userId: existingUser.id, organizationId },
            },
            select: { id: true },
        });
        if (existingMembership) {
            throw new AppError(409, "This person is already a member of your organization");
        }
    }

    // One active invitation per (organization, email) at a time — reject
    // rather than silently replacing, per the staff-invitation lifecycle
    // (distinct from the platform-owner flow's silent revoke-and-replace,
    // which stays exactly as-is for its own re-invite feature).
    const pending = await prisma.invitation.findFirst({
        where: { organizationId, email: input.email, type: "TENANT_MEMBER", status: "PENDING", expiresAt: { gte: new Date() } },
        select: { id: true },
    });
    if (pending) {
        throw new AppError(409, "An invitation is already pending for this email");
    }

    await sendInvitation(input.email, invitedBy, "TENANT_MEMBER", {
        organizationId,
        role: input.role,
        organizationName: organization.name,
    });
}

// Applies the same single expiration rule as deriveInvitationStatus, but as
// a WHERE clause — a status=EXPIRED filter must include PENDING rows that
// are already past expiresAt (not yet flipped in the DB), and status=PENDING
// must exclude them, or filtering and display would disagree.
function buildInvitationStatusFilter(
    status: Exclude<InvitationStatusFilter, "ALL"> | undefined,
): Prisma.InvitationWhereInput {
    if (!status) return {};
    if (status === "PENDING") return { status: "PENDING", expiresAt: { gte: new Date() } };
    if (status === "EXPIRED") {
        return {
            OR: [{ status: "EXPIRED" }, { status: "PENDING", expiresAt: { lt: new Date() } }],
        };
    }
    return { status };
}

async function buildInvitationSearchFilter(
    search: string | undefined,
): Promise<Prisma.InvitationWhereInput> {
    if (!search) return {};
    // Invitation.invitedBy is a plain User id, not a Prisma relation (see
    // schema.prisma) — matching "inviter name/email" resolves the
    // candidate user ids first, then filters invitations by that set,
    // rather than a relational join.
    const matchingInviters = await prisma.user.findMany({
        where: {
            OR: [
                { name: { contains: search, mode: "insensitive" } },
                { email: { contains: search, mode: "insensitive" } },
            ],
        },
        select: { id: true },
    });
    return {
        OR: [
            { email: { contains: search, mode: "insensitive" } },
            ...(matchingInviters.length
                ? [{ invitedBy: { in: matchingInviters.map((u) => u.id) } }]
                : []),
        ],
    };
}

async function countByStatus(
    organizationId: string,
    status: Exclude<InvitationStatusFilter, "ALL">,
): Promise<number> {
    return prisma.invitation.count({
        where: {
            organizationId,
            type: "TENANT_MEMBER",
            ...buildInvitationStatusFilter(status),
        },
    });
}

const INVITATION_SELECT = {
    id: true,
    email: true,
    role: true,
    status: true,
    invitedBy: true,
    createdAt: true,
    expiresAt: true,
    acceptedAt: true,
} satisfies Prisma.InvitationSelect;

type InvitationRow = Prisma.InvitationGetPayload<{ select: typeof INVITATION_SELECT }>;

function toInvitationListItem(
    invitation: InvitationRow,
    inviterById: Map<string, { id: string; name: string; email: string }>,
): StaffInvitationListItem {
    return {
        id: invitation.id,
        email: invitation.email,
        type: "TENANT_MEMBER",
        // Always set for TENANT_MEMBER invitations created through
        // inviteStaffMember (the only path that sets organizationId, which
        // this query already filters on) — sendInvitation always writes
        // role alongside organizationId for the tenant option, never one
        // without the other.
        role: invitation.role!,
        status: deriveInvitationStatus(invitation),
        invitedBy: invitation.invitedBy ? (inviterById.get(invitation.invitedBy) ?? null) : null,
        createdAt: invitation.createdAt.toISOString(),
        expiresAt: invitation.expiresAt.toISOString(),
        acceptedAt: invitation.acceptedAt?.toISOString() ?? null,
    };
}

// Tenant Invitation Directory: only ever TENANT_MEMBER invitations for this
// organization — PLATFORM_OWNER and LEGACY belong to unrelated workflows
// and must never surface here. Read-only, available to every tenant role
// including PLATFORM_VIEW (see StaffController).
export async function listStaffInvitations(
    organizationId: string,
    query: StaffInvitationListQuery,
): Promise<StaffInvitationListResult> {
    const { search, status, page, pageSize } = query;
    const statusFilter = status && status !== "ALL" ? status : undefined;

    const where: Prisma.InvitationWhereInput = {
        organizationId,
        type: "TENANT_MEMBER",
        ...(await buildInvitationSearchFilter(search)),
        ...buildInvitationStatusFilter(statusFilter),
    };

    const [total, invitations, pending, accepted, expired, revoked] = await Promise.all([
        prisma.invitation.count({ where }),
        prisma.invitation.findMany({
            where,
            select: INVITATION_SELECT,
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            skip: (page - 1) * pageSize,
            take: pageSize,
        }),
        countByStatus(organizationId, "PENDING"),
        countByStatus(organizationId, "ACCEPTED"),
        countByStatus(organizationId, "EXPIRED"),
        countByStatus(organizationId, "REVOKED"),
    ]);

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

    const summary: StaffInvitationSummary = { pending, accepted, expired, revoked };

    return {
        data: invitations.map((i) => toInvitationListItem(i, inviterById)),
        pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
        summary,
    };
}

// Ownership + type gate every invitation mutation shares: a 404 here means
// either the id doesn't exist, it belongs to another organization, or it
// isn't a TENANT_MEMBER invitation (e.g. someone probing with a
// PLATFORM_OWNER id) — all three collapse to the same response so nothing
// about another organization's data is ever revealed.
async function findOwnedTenantInvitation(organizationId: string, invitationId: string) {
    const invitation = await prisma.invitation.findFirst({
        where: { id: invitationId, organizationId, type: "TENANT_MEMBER" },
    });
    if (!invitation) throw new AppError(404, "Invitation not found");
    return invitation;
}

// Only OWNER/ADMIN reach this (requireStaffInvitationAccess, same gate as
// inviteStaffMember). Eligible from PENDING, EXPIRED, or a lazily-expired
// PENDING row — only an already-ACCEPTED invitation is rejected here;
// resendInvitationToken enforces the resend cooldown.
export async function resendStaffInvitation(
    organizationId: string,
    invitationId: string,
): Promise<{ email: string }> {
    const invitation = await findOwnedTenantInvitation(organizationId, invitationId);
    if (deriveInvitationStatus(invitation) === "ACCEPTED") {
        throw new AppError(409, "An accepted invitation cannot be resent");
    }
    await resendInvitationToken(invitation);
    return { email: invitation.email };
}

export async function editStaffInvitation(organizationId: string, invitationId: string, role: InviteStaffInput["role"]) {
    const invitation = await findOwnedTenantInvitation(organizationId, invitationId);
    const result = await prisma.invitation.updateMany({
        where: { id: invitation.id, status: "PENDING", expiresAt: { gte: new Date() } },
        data: { role },
    });
    if (!result.count) throw new AppError(409, "Only pending invitations can be edited.");
    return { email: invitation.email, role };
}

export async function getStaffInvitationLink(organizationId: string, invitationId: string) {
    const invitation = await findOwnedTenantInvitation(organizationId, invitationId);
    if (deriveInvitationStatus(invitation) !== "PENDING") {
        throw new AppError(409, "Only pending invitations have an active link.");
    }
    return { url: staffInvitationUrl(invitation) };
}

export async function revokeStaffInvitation(
    organizationId: string,
    invitationId: string,
): Promise<{ email: string }> {
    const invitation = await findOwnedTenantInvitation(organizationId, invitationId);
    await revokeInvitationById(invitationId);
    return { email: invitation.email };
}

export async function deleteStaffInvitation(
    organizationId: string,
    invitationId: string,
): Promise<{ email: string }> {
    const invitation = await findOwnedTenantInvitation(organizationId, invitationId);
    await deleteInvitationById(invitationId);
    return { email: invitation.email };
}

interface StaffActor {
    userId: string;
    role: string;
}

// Guards shared by role changes and removal: the owner is permanent, nobody
// edits themselves, and only the owner touches the ADMIN tier (so an admin
// can't mint more admins or demote a peer).
async function findManageableMember(organizationId: string, actor: StaffActor, userId: string) {
    const membership = await prisma.organizationMembership.findFirst({
        where: { organizationId, userId },
        include: WITH_USER,
    });
    if (!membership) throw new AppError(404, "Staff member not found");
    if (membership.role === "OWNER") {
        throw new AppError(
            409,
            "The owner's role can't be changed and the owner can't be removed.",
        );
    }
    if (userId === actor.userId) {
        throw new AppError(409, "You can't change your own role or remove yourself.");
    }
    if (membership.role === "ADMIN" && actor.role !== "OWNER") {
        throw new AppError(403, "Only the owner can change or remove an admin.");
    }
    return membership;
}

export async function updateStaffRole(
    organizationId: string,
    actor: StaffActor,
    userId: string,
    role: UpdateStaffRoleInput["role"],
): Promise<{ member: StaffDetail; previousRole: string }> {
    const membership = await findManageableMember(organizationId, actor, userId);
    if (role === "ADMIN" && actor.role !== "OWNER") {
        throw new AppError(403, "Only the owner can make someone an admin.");
    }
    if (membership.role === role) {
        return { member: toListItem(membership), previousRole: membership.role };
    }
    const updated = await prisma.organizationMembership.update({
        where: { id: membership.id },
        data: { role },
        include: WITH_USER,
    });
    return { member: toListItem(updated), previousRole: membership.role };
}

// Removes the membership (their per-member permission overrides go with it);
// the user account itself stays — they may belong elsewhere or be re-invited.
export async function removeStaff(
    organizationId: string,
    actor: StaffActor,
    userId: string,
): Promise<StaffDetail> {
    const membership = await findManageableMember(organizationId, actor, userId);
    await prisma.$transaction(async (tx) => {
        const employee = await tx.employee.findUnique({ where: { membershipId: membership.id }, select: { id: true } });
        if (employee) {
            const unlinked = await tx.employee.update({ where: { id: employee.id }, data: { membershipId: null } });
            await syncCheckInPeriod(tx, unlinked);
        }
        await tx.organizationMembership.delete({ where: { id: membership.id } });
    });
    return toListItem(membership);
}
