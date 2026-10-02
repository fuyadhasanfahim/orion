import type { NextFunction, Request, Response } from "express";
import {
    sendOwnerInvitationSchema,
    createOrganizationSchema,
    organizationIdParamSchema,
    invitationIdParamSchema,
    editOwnerInvitationSchema,
} from "./platform.schema.js";
import {
    sendOwnerInvitation,
    listOwnerInvitations,
    editOwnerInvitation,
    reinviteOwner,
    createOrganizationForInvitedOwner,
    listOrganizations,
    getOrganizationDetail,
    getPlatformSummary,
    assertOrganizationExists,
} from "./platform.service.js";
import {
    setPlatformViewCookie,
    clearPlatformViewCookie,
    setActiveHotelCookie,
} from "../../lib/platform-view-cookie.js";
import type { AuthedRequest } from "../../middlewares/require-session.js";

export async function sendOwnerInvitationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { email } = sendOwnerInvitationSchema.parse(req.body);
        const { userId } = (req as AuthedRequest).session;
        await sendOwnerInvitation(email, userId);
        res.status(201).json({ message: "Invitation sent" });
    } catch (err) {
        next(err);
    }
}

export async function listOwnerInvitationsHandler(
    _req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const invitations = await listOwnerInvitations();
        res.status(200).json({ invitations });
    } catch (err) {
        next(err);
    }
}

export async function editOwnerInvitationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { invitationId } = invitationIdParamSchema.parse(req.params);
        const { email } = editOwnerInvitationSchema.parse(req.body);
        const { userId } = (req as AuthedRequest).session;
        await editOwnerInvitation(invitationId, email, userId);
        res.status(200).json({ message: "Invitation updated" });
    } catch (err) {
        next(err);
    }
}

export async function reinviteOwnerHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { invitationId } = invitationIdParamSchema.parse(req.params);
        const { userId } = (req as AuthedRequest).session;
        await reinviteOwner(invitationId, userId);
        res.status(200).json({ message: "Invitation resent" });
    } catch (err) {
        next(err);
    }
}

export async function createOrganizationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const input = createOrganizationSchema.parse(req.body);
        const { userId, userEmail } = (req as AuthedRequest).session;
        const result = await createOrganizationForInvitedOwner(userId, userEmail, input);
        // An owner opening a second hotel starts working in the new one.
        setActiveHotelCookie(res, userId, result.organizationId);
        res.status(201).json(result);
    } catch (err) {
        next(err);
    }
}

export async function listOrganizationsHandler(
    _req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const organizations = await listOrganizations();
        res.status(200).json({ organizations });
    } catch (err) {
        next(err);
    }
}

export async function getPlatformSummaryHandler(
    _req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const summary = await getPlatformSummary();
        res.status(200).json(summary);
    } catch (err) {
        next(err);
    }
}

export async function getOrganizationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = organizationIdParamSchema.parse(req.params);
        const detail = await getOrganizationDetail(organizationId);
        res.status(200).json(detail);
    } catch (err) {
        next(err);
    }
}

export async function viewOrganizationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = organizationIdParamSchema.parse(req.params);
        await assertOrganizationExists(organizationId);
        const { userId } = (req as AuthedRequest).session;
        setPlatformViewCookie(res, userId, organizationId);
        res.status(200).json({ organizationId });
    } catch (err) {
        next(err);
    }
}

export async function exitOrganizationViewHandler(
    _req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        clearPlatformViewCookie(res);
        res.status(200).json({ ok: true });
    } catch (err) {
        next(err);
    }
}
