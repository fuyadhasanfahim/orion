import type { NextFunction, Request, Response } from "express";
import { getTenantContext } from "./tenant.service.js";
import { readPlatformViewOrganizationId } from "../../lib/platform-view-cookie.js";
import type { AuthedRequest } from "../../middlewares/require-session.js";

export async function getTenantContextHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { userId, userName, userEmail, platformRole } = (req as AuthedRequest).session;
        const viewOrganizationId =
            platformRole === "SUPER_ADMIN" ? readPlatformViewOrganizationId(req, userId) : null;
        const context = await getTenantContext({
            userId,
            userName,
            userEmail,
            platformRole,
            viewOrganizationId,
        });
        res.status(200).json(context);
    } catch (err) {
        next(err);
    }
}
