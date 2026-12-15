import type { NextFunction, Request, Response } from "express";
import { listHousekeepingRoomsQuerySchema } from "./housekeeping.schema.js";
import { listHousekeepingRooms } from "./housekeeping.service.js";
import type { TenantScopedRequest } from "../../middlewares/require-tenant-context.js";

export async function listHousekeepingRoomsHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { status } = listHousekeepingRoomsQuerySchema.parse(req.query);
        const rooms = await listHousekeepingRooms(organizationId, status);
        res.status(200).json({ rooms });
    } catch (err) {
        next(err);
    }
}
