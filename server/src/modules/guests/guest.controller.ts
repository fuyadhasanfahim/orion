import type { NextFunction, Request, Response } from "express";
import { guestListQuerySchema, guestIdParamSchema } from "./guest.schema.js";
import { listGuests, getGuest } from "./guest.service.js";
import type { TenantScopedRequest } from "../../middlewares/require-tenant-context.js";

export async function listGuestsHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const query = guestListQuerySchema.parse(req.query);
        const result = await listGuests(organizationId, query);
        res.status(200).json(result);
    } catch (err) {
        next(err);
    }
}

export async function getGuestHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = guestIdParamSchema.parse(req.params);
        const detail = await getGuest(organizationId, id);
        res.status(200).json(detail);
    } catch (err) {
        next(err);
    }
}
