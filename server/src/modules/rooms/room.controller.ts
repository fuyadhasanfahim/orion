import type { NextFunction, Request, Response } from "express";
import {
    createRoomSchema,
    updateRoomSchema,
    updateRoomStatusSchema,
    roomIdParamSchema,
    createRoomBlockSchema,
    roomBlockParamSchema,
} from "./room.schema.js";
import {
    listRooms,
    getRoom,
    createRoom,
    updateRoom,
    updateRoomStatus,
    deleteRoom,
    listRoomBlocks,
    createRoomBlock,
    deleteRoomBlock,
} from "./room.service.js";
import type { TenantScopedRequest } from "../../middlewares/require-tenant-context.js";

export async function listRoomsHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const rooms = await listRooms(organizationId);
        res.status(200).json({ rooms });
    } catch (err) {
        next(err);
    }
}

export async function getRoomHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = roomIdParamSchema.parse(req.params);
        const room = await getRoom(organizationId, id);
        res.status(200).json(room);
    } catch (err) {
        next(err);
    }
}

export async function createRoomHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const input = createRoomSchema.parse(req.body);
        const room = await createRoom(organizationId, input);
        res.status(201).json(room);
    } catch (err) {
        next(err);
    }
}

export async function updateRoomHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = roomIdParamSchema.parse(req.params);
        const input = updateRoomSchema.parse(req.body);
        const room = await updateRoom(organizationId, id, input);
        res.status(200).json(room);
    } catch (err) {
        next(err);
    }
}

export async function updateRoomStatusHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = roomIdParamSchema.parse(req.params);
        const { status } = updateRoomStatusSchema.parse(req.body);
        const room = await updateRoomStatus(organizationId, id, status);
        res.status(200).json(room);
    } catch (err) {
        next(err);
    }
}

export async function deleteRoomHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = roomIdParamSchema.parse(req.params);
        await deleteRoom(organizationId, id);
        res.status(200).json({ message: "Room deleted" });
    } catch (err) {
        next(err);
    }
}

export async function listRoomBlocksHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = roomIdParamSchema.parse(req.params);
        const blocks = await listRoomBlocks(organizationId, id);
        res.status(200).json({ blocks });
    } catch (err) {
        next(err);
    }
}

export async function createRoomBlockHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = roomIdParamSchema.parse(req.params);
        const input = createRoomBlockSchema.parse(req.body);
        const block = await createRoomBlock(organizationId, id, input);
        res.status(201).json(block);
    } catch (err) {
        next(err);
    }
}

export async function deleteRoomBlockHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id, blockId } = roomBlockParamSchema.parse(req.params);
        await deleteRoomBlock(organizationId, id, blockId);
        res.status(200).json({ message: "Maintenance block removed" });
    } catch (err) {
        next(err);
    }
}
