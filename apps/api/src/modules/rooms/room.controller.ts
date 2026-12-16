import { optionalListPage } from "../../core/pagination.js";
import { Controller, Get, Post, Patch, Delete, Req } from "@nestjs/common";
import type { Request } from "express";
import { UseRequestGuards } from "../../core/request-guards.js";
import { ScopedController } from "../../core/scoped.controller.js";
import { requireRoomCapacity } from "../../middlewares/require-plan.js";
import { requireSession } from "../../middlewares/require-session.js";
import {
    requireTenantContext,
    requireRoomRead,
    requireTenantMutationAccess,
    requireRoomStatusAccess,
    type TenantScopedRequest,
} from "../../middlewares/require-tenant-context.js";
import {
    createRoomSchema,
    updateRoomSchema,
    updateRoomStatusSchema,
    roomIdParamSchema,
    createRoomBlockSchema,
    roomBlockParamSchema,
} from "./room.schema.js";
import {
    listRoomsPage,
    getRoom,
    createRoom,
    updateRoom,
    updateRoomStatus,
    deleteRoom,
    listRoomBlocks,
    createRoomBlock,
    deleteRoomBlock,
} from "./room.service.js";
import { logActivity } from "../../lib/activity.js";

@Controller("api/rooms")
@UseRequestGuards(requireSession, requireTenantContext, requireRoomRead)
export class RoomController extends ScopedController {
    @Get()
    async listRooms(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { rows: rooms, pagination } = await listRoomsPage(organizationId, optionalListPage(req.query));
        return { rooms, pagination };
    }

    @Get(":id")
    async getRoom(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = roomIdParamSchema.parse(req.params);
        const room = await getRoom(organizationId, id);
        return room;
    }

    @Post()
    @UseRequestGuards(requireTenantMutationAccess, requireRoomCapacity)
    async createRoom(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const input = createRoomSchema.parse(req.body);
        const room = await createRoom(organizationId, input);
        await logActivity(req, {
            action: "room.created",
            category: "room",
            entityId: room.id,
            summary: `Added room ${room.roomNumber} (${room.roomType.name})`,
        });
        return room;
    }

    @Patch(":id")
    @UseRequestGuards(requireTenantMutationAccess)
    async updateRoom(@Req() req: Request) {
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
        return room;
    }

    // Dedicated endpoint rather than allowing status through the generic PATCH
    // above — keeps the transition matrix (room.service.ts) as the only path
    // that can ever change status.
    @Patch(":id/status")
    @UseRequestGuards(requireRoomStatusAccess)
    async updateRoomStatus(@Req() req: Request) {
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
        return room;
    }

    @Delete(":id")
    @UseRequestGuards(requireTenantMutationAccess)
    async deleteRoom(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = roomIdParamSchema.parse(req.params);
        const deleted = await deleteRoom(organizationId, id);
        await logActivity(req, {
            action: "room.deleted",
            category: "room",
            entityId: id,
            summary: `Deleted room ${deleted.roomNumber}`,
        });
        return { message: "Room deleted" };
    }

    // Scheduled maintenance windows. Same inventory-mutation roles as room
    // status: taking a room out of the bookable pool is an inventory decision.
    @Get(":id/blocks")
    async listRoomBlocks(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = roomIdParamSchema.parse(req.params);
        const blocks = await listRoomBlocks(organizationId, id);
        return { blocks };
    }

    @Post(":id/blocks")
    @UseRequestGuards(requireTenantMutationAccess)
    async createRoomBlock(@Req() req: Request) {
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
        return block;
    }

    @Delete(":id/blocks/:blockId")
    @UseRequestGuards(requireTenantMutationAccess)
    async deleteRoomBlock(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id, blockId } = roomBlockParamSchema.parse(req.params);
        const removed = await deleteRoomBlock(organizationId, id, blockId);
        await logActivity(req, {
            action: "room.maintenance_removed",
            category: "room",
            entityId: id,
            summary: `Removed maintenance (${removed.reason}) from room ${removed.roomNumber}`,
        });
        return { message: "Maintenance block removed" };
    }
}
