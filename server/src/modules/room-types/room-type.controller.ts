import type { NextFunction, Request, Response } from "express";
import {
    createRoomTypeSchema,
    updateRoomTypeSchema,
    roomTypeIdParamSchema,
} from "./room-type.schema.js";
import {
    listRoomTypes,
    getRoomType,
    createRoomType,
    updateRoomType,
    deleteRoomType,
} from "./room-type.service.js";
import type { TenantScopedRequest } from "../../middlewares/require-tenant-context.js";

export async function listRoomTypesHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const roomTypes = await listRoomTypes(organizationId);
        res.status(200).json({ roomTypes });
    } catch (err) {
        next(err);
    }
}

export async function getRoomTypeHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = roomTypeIdParamSchema.parse(req.params);
        const roomType = await getRoomType(organizationId, id);
        res.status(200).json(roomType);
    } catch (err) {
        next(err);
    }
}

export async function createRoomTypeHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const input = createRoomTypeSchema.parse(req.body);
        const roomType = await createRoomType(organizationId, input);
        res.status(201).json(roomType);
    } catch (err) {
        next(err);
    }
}

export async function updateRoomTypeHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = roomTypeIdParamSchema.parse(req.params);
        const input = updateRoomTypeSchema.parse(req.body);
        const roomType = await updateRoomType(organizationId, id, input);
        res.status(200).json(roomType);
    } catch (err) {
        next(err);
    }
}

export async function deleteRoomTypeHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = roomTypeIdParamSchema.parse(req.params);
        await deleteRoomType(organizationId, id);
        res.status(200).json({ message: "Room type deleted" });
    } catch (err) {
        next(err);
    }
}
