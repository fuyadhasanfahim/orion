import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../core/errors.js";
import { getTenantContext } from "./tenant.service.js";
import { setActiveHotelCookie } from "../../lib/platform-view-cookie.js";
import { tenantContextParams } from "../../middlewares/require-tenant-context.js";
import type { AuthedRequest } from "../../middlewares/require-session.js";

export async function getTenantContextHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        res.status(200).json(await getTenantContext(tenantContextParams(req)));
    } catch (err) {
        next(err);
    }
}

const switchSchema = z.object({ organizationId: z.string().min(1) });

/** Staff in several hotels: work in this one from now on. */
export async function switchHotelHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { userId } = (req as AuthedRequest).session;
        const { organizationId } = switchSchema.parse(req.body);
        const membership = await prisma.organizationMembership.findUnique({
            where: { userId_organizationId: { userId, organizationId } },
            select: { id: true },
        });
        // Same answer whether the hotel doesn't exist or isn't theirs.
        if (!membership) throw new AppError(404, "Hotel not found");
        setActiveHotelCookie(res, userId, organizationId);
        res.status(200).json({ organizationId });
    } catch (err) {
        next(err);
    }
}
