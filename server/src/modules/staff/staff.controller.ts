import type { NextFunction, Request, Response } from "express";
import {
    staffListQuerySchema,
    staffIdParamSchema,
    inviteStaffSchema,
    staffInvitationListQuerySchema,
    invitationIdParamSchema,
} from "./staff.schema.js";
import {
    listStaff,
    getStaff,
    inviteStaffMember,
    listStaffInvitations,
    resendStaffInvitation,
    revokeStaffInvitation,
    deleteStaffInvitation,
} from "./staff.service.js";
import type { TenantScopedRequest } from "../../middlewares/require-tenant-context.js";
import type { AuthedRequest } from "../../middlewares/require-session.js";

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
        await resendStaffInvitation(organizationId, id);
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
        await revokeStaffInvitation(organizationId, id);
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
        await deleteStaffInvitation(organizationId, id);
        res.status(200).json({ message: "Invitation deleted" });
    } catch (err) {
        next(err);
    }
}
