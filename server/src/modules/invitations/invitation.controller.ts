import type { NextFunction, Request, Response } from "express";
import { sendInvitationSchema } from "./invitation.schema.js";
import { sendInvitation, validateInvitation, acceptInvitation } from "./invitation.service.js";
import type { AuthedRequest } from "../../middlewares/require-session.js";
import { AppError } from "../../core/errors.js";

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
        const { userEmail } = (req as AuthedRequest).session;
        await acceptInvitation(token, userEmail);
        res.status(200).json({ message: "Invitation accepted" });
    } catch (err) {
        next(err);
    }
}
