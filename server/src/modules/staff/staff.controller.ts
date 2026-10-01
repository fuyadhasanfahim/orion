import type { NextFunction, Request, Response } from "express";
import {
    staffListQuerySchema,
    staffIdParamSchema,
    inviteStaffSchema,
    staffInvitationListQuerySchema,
    invitationIdParamSchema,
    updateStaffRoleSchema,
} from "./staff.schema.js";
import {
    listStaff,
    getStaff,
    inviteStaffMember,
    listStaffInvitations,
    resendStaffInvitation,
    revokeStaffInvitation,
    deleteStaffInvitation,
    updateStaffRole,
    removeStaff,
} from "./staff.service.js";
import type { TenantScopedRequest } from "../../middlewares/require-tenant-context.js";
import type { AuthedRequest } from "../../middlewares/require-session.js";
import { logActivity } from "../../lib/activity.js";

export async function listStaffHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const query = staffListQuerySchema.parse(req.query);
        const result = await listStaff(organizationId, query);
        res.status(200).json(result);
    } catch (err) {
        next(err);
    }
}

export async function getStaffHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = staffIdParamSchema.parse(req.params);
        const detail = await getStaff(organizationId, id);
        res.status(200).json(detail);
    } catch (err) {
        next(err);
    }
}

export async function listStaffInvitationsHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const query = staffInvitationListQuerySchema.parse(req.query);
        const result = await listStaffInvitations(organizationId, query);
        res.status(200).json(result);
    } catch (err) {
        next(err);
    }
}

export async function inviteStaffHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { userId } = (req as AuthedRequest).session;
        const input = inviteStaffSchema.parse(req.body);
        await inviteStaffMember(organizationId, userId, input);
        await logActivity(req, {
            action: "team.invited",
            category: "team",
            summary: `Invited ${input.email} as ${input.role.toLowerCase()}`,
        });
        res.status(201).json({ message: "Invitation sent" });
    } catch (err) {
        next(err);
    }
}

export async function resendStaffInvitationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = invitationIdParamSchema.parse(req.params);
        const resent = await resendStaffInvitation(organizationId, id);
        await logActivity(req, {
            action: "team.invitation_resent",
            category: "team",
            entityId: id,
            summary: `Resent the invitation to ${resent.email}`,
        });
        res.status(200).json({ message: "Invitation resent" });
    } catch (err) {
        next(err);
    }
}

export async function revokeStaffInvitationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = invitationIdParamSchema.parse(req.params);
        const revoked = await revokeStaffInvitation(organizationId, id);
        await logActivity(req, {
            action: "team.invitation_revoked",
            category: "team",
            entityId: id,
            summary: `Revoked the invitation to ${revoked.email}`,
        });
        res.status(200).json({ message: "Invitation revoked" });
    } catch (err) {
        next(err);
    }
}

export async function deleteStaffInvitationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = invitationIdParamSchema.parse(req.params);
        const deleted = await deleteStaffInvitation(organizationId, id);
        await logActivity(req, {
            action: "team.invitation_deleted",
            category: "team",
            entityId: id,
            summary: `Deleted the invitation to ${deleted.email}`,
        });
        res.status(200).json({ message: "Invitation deleted" });
    } catch (err) {
        next(err);
    }
}

const roleLabel = (role: string) => role.charAt(0) + role.slice(1).toLowerCase();

export async function updateStaffRoleHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId, access } = (req as TenantScopedRequest).tenant;
        const { userId } = (req as AuthedRequest).session;
        const { id } = staffIdParamSchema.parse(req.params);
        const { role } = updateStaffRoleSchema.parse(req.body);
        const { member, previousRole } = await updateStaffRole(
            organizationId,
            { userId, role: access.role },
            id,
            role,
        );
        if (previousRole !== member.role) {
            await logActivity(req, {
                action: "team.role_changed",
                category: "team",
                entityId: id,
                summary: `Changed ${member.name}'s role from ${roleLabel(previousRole)} to ${roleLabel(member.role)}`,
            });
        }
        res.status(200).json(member);
    } catch (err) {
        next(err);
    }
}

export async function removeStaffHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId, access } = (req as TenantScopedRequest).tenant;
        const { userId } = (req as AuthedRequest).session;
        const { id } = staffIdParamSchema.parse(req.params);
        const removed = await removeStaff(organizationId, { userId, role: access.role }, id);
        await logActivity(req, {
            action: "team.removed",
            category: "team",
            entityId: id,
            summary: `Removed ${removed.name} (${roleLabel(removed.role)}) from the hotel`,
        });
        res.status(200).json({ message: "Staff member removed" });
    } catch (err) {
        next(err);
    }
}
