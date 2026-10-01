import type { NextFunction, Request, Response } from "express";
import {
    guestListQuerySchema,
    guestIdParamSchema,
    mergeGuestSchema,
    updateGuestSchema,
} from "./guest.schema.js";
import {
    listGuests,
    getGuest,
    updateGuest,
    findDuplicateGuests,
    mergeGuests,
} from "./guest.service.js";
import { logActivity } from "../../lib/activity.js";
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

export async function updateGuestHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = guestIdParamSchema.parse(req.params);
        const guest = await updateGuest(organizationId, id, updateGuestSchema.parse(req.body));
        await logActivity(req, {
            action: "guest.updated",
            category: "reservation",
            entityId: id,
            summary: `Updated guest profile for ${guest.name}`,
        });
        res.status(200).json(guest);
    } catch (err) {
        next(err);
    }
}

export async function guestDuplicatesHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = guestIdParamSchema.parse(req.params);
        res.status(200).json({ guests: await findDuplicateGuests(organizationId, id) });
    } catch (err) {
        next(err);
    }
}

export async function mergeGuestHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = guestIdParamSchema.parse(req.params);
        const { duplicateId } = mergeGuestSchema.parse(req.body);
        const result = await mergeGuests(organizationId, id, duplicateId);
        await logActivity(req, {
            action: "guest.merged",
            category: "reservation",
            entityId: id,
            summary: `Merged duplicate guest ${result.removed.name} (${result.removed.phone}) into ${result.kept.name} — ${result.movedReservations} reservation(s) moved`,
        });
        res.status(200).json(result);
    } catch (err) {
        next(err);
    }
}
