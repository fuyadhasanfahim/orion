import { optionalListPage } from "../../core/pagination.js";
import { Controller, Get, Post, Patch, Delete, Req } from "@nestjs/common";
import type { Request } from "express";
import { UseRequestGuards } from "../../core/request-guards.js";
import { ScopedController } from "../../core/scoped.controller.js";
import { requireSession } from "../../middlewares/require-session.js";
import {
    requireTenantContext,
    requireRoomRead,
    requireTenantMutationAccess,
    type TenantScopedRequest,
} from "../../middlewares/require-tenant-context.js";
import {
    createRoomTypeSchema,
    updateRoomTypeSchema,
    roomTypeIdParamSchema,
} from "./room-type.schema.js";
import {
    listRoomTypesPage,
    getRoomType,
    createRoomType,
    updateRoomType,
    deleteRoomType,
} from "./room-type.service.js";
import { logActivity } from "../../lib/activity.js";

@Controller("api/room-types")
@UseRequestGuards(requireSession, requireTenantContext, requireRoomRead)
export class RoomTypeController extends ScopedController {
    @Get()
    async listRoomTypes(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { rows: roomTypes, pagination } = await listRoomTypesPage(organizationId, optionalListPage(req.query));
        return { roomTypes, pagination };
    }

    @Get(":id")
    async getRoomType(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = roomTypeIdParamSchema.parse(req.params);
        const roomType = await getRoomType(organizationId, id);
        return roomType;
    }

    @Post()
    @UseRequestGuards(requireTenantMutationAccess)
    async createRoomType(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const input = createRoomTypeSchema.parse(req.body);
        const roomType = await createRoomType(organizationId, input);
        await logActivity(req, {
            action: "room_type.created",
            category: "room",
            entityId: roomType.id,
            summary: `Added room type ${roomType.name}`,
        });
        return roomType;
    }

    @Patch(":id")
    @UseRequestGuards(requireTenantMutationAccess)
    async updateRoomType(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = roomTypeIdParamSchema.parse(req.params);
        const input = updateRoomTypeSchema.parse(req.body);
        const roomType = await updateRoomType(organizationId, id, input);
        await logActivity(req, {
            action: "room_type.updated",
            category: "room",
            entityId: roomType.id,
            summary: `Updated room type ${roomType.name}`,
        });
        return roomType;
    }

    @Delete(":id")
    @UseRequestGuards(requireTenantMutationAccess)
    async deleteRoomType(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = roomTypeIdParamSchema.parse(req.params);
        const deleted = await deleteRoomType(organizationId, id);
        await logActivity(req, {
            action: "room_type.deleted",
            category: "room",
            entityId: id,
            summary: `Deleted room type ${deleted.name}`,
        });
        return { message: "Room type deleted" };
    }
}
