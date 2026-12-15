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
import { logActivity } from "../../lib/activity.js";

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
        await logActivity(req, {
            action: "room.created",
            category: "room",
            entityId: room.id,
            summary: `Added room ${room.roomNumber} (${room.roomType.name})`,
        });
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
        await logActivity(req, {
            action: "room.updated",
            category: "room",
            entityId: room.id,
            summary: `Updated room ${room.roomNumber}`,
        });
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
        await logActivity(req, {
            action: "room.status_changed",
            category: "room",
            entityId: room.id,
            summary: `Marked room ${room.roomNumber} as ${room.status.toLowerCase().replace(/_/g, " ")}`,
            metadata: { status: room.status },
        });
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
        const deleted = await deleteRoom(organizationId, id);
        await logActivity(req, {
            action: "room.deleted",
            category: "room",
            entityId: id,
            summary: `Deleted room ${deleted.roomNumber}`,
        });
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
        await logActivity(req, {
            action: "room.maintenance_scheduled",
            category: "room",
            entityId: id,
            summary: `Scheduled maintenance (${block.reason}) for room ${(await getRoom(organizationId, id)).roomNumber}, ${block.startDate} → ${block.endDate}`,
        });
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
        const removed = await deleteRoomBlock(organizationId, id, blockId);
        await logActivity(req, {
            action: "room.maintenance_removed",
            category: "room",
            entityId: id,
            summary: `Removed maintenance (${removed.reason}) from room ${removed.roomNumber}`,
        });
        res.status(200).json({ message: "Maintenance block removed" });
    } catch (err) {
        next(err);
    }
}
