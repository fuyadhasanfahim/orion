import type { NextFunction, Request, Response } from "express";
import { sendInvitationSchema, setupTenantInvitationSchema } from "./invitation.schema.js";
import {
    sendInvitation,
    validateInvitation,
    acceptInvitation,
    setupTenantInvitation,
} from "./invitation.service.js";
import type { AuthedRequest } from "../../middlewares/require-session.js";
import { AppError } from "../../core/errors.js";
import { setActiveHotelCookie } from "../../lib/platform-view-cookie.js";

export async function sendInvitationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { email } = sendInvitationSchema.parse(req.body);
        const { userId } = (req as AuthedRequest).session;
        // Reached via the tenant "Invite user" form — reserved for staff
        // invitations. TENANT_MEMBER acceptance isn't implemented yet.
        await sendInvitation(email, userId, "TENANT_MEMBER");
        res.status(201).json({ message: "Invitation sent" });
    } catch (err) {
        next(err);
    }
}

export async function validateInvitationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const token = req.params.token;
        if (typeof token !== "string" || !token)
            throw new AppError(400, "Missing invitation token");
        const result = await validateInvitation(token);
        res.status(200).json(result);
    } catch (err) {
        next(err);
    }
}

export async function acceptInvitationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const token = req.params.token;
        if (typeof token !== "string" || !token)
            throw new AppError(400, "Missing invitation token");
        const { userId, userEmail } = (req as AuthedRequest).session;
        const { organizationId } = await acceptInvitation(token, userEmail, userId);
        // Someone who already works elsewhere lands in the hotel they just joined.
        if (organizationId) setActiveHotelCookie(res, userId, organizationId);
        res.status(200).json({ message: "Invitation accepted" });
    } catch (err) {
        next(err);
    }
}

// No requireSession — the whole point is this creates the session. Reached
// only by a brand-new invited staff member (see InvitationCard on the
// frontend, which only routes here when hasAccount is false); an existing
// account goes through /sign-in instead.
export async function setupTenantInvitationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const token = req.params.token;
        if (typeof token !== "string" || !token)
            throw new AppError(400, "Missing invitation token");
        const input = setupTenantInvitationSchema.parse(req.body);
        const { setCookies } = await setupTenantInvitation(token, input);
        if (setCookies.length > 0) res.setHeader("Set-Cookie", setCookies);
        res.status(200).json({ message: "Account created" });
    } catch (err) {
        next(err);
    }
}
