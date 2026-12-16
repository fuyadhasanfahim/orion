import { optionalListPage } from "../../core/pagination.js";
import { Controller, Get, Req } from "@nestjs/common";
import type { Request } from "express";
import { UseRequestGuards } from "../../core/request-guards.js";
import { ScopedController } from "../../core/scoped.controller.js";
import { requireSession } from "../../middlewares/require-session.js";
import {
    requireTenantContext,
    requireRoomRead,
    type TenantScopedRequest,
} from "../../middlewares/require-tenant-context.js";
import { listHousekeepingRoomsQuerySchema } from "./housekeeping.schema.js";
import { listHousekeepingRoomsPage } from "./housekeeping.service.js";

@Controller("api/housekeeping")
@UseRequestGuards(requireSession, requireTenantContext, requireRoomRead)
export class HousekeepingController extends ScopedController {
    // Read-only module: status mutation reuses the existing
    // PATCH /api/rooms/:id/status endpoint in RoomController rather than a
    // second mutation path, so the transition matrix stays defined in one place.
    @Get("rooms")
    async listHousekeepingRooms(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { status } = listHousekeepingRoomsQuerySchema.parse(req.query);
        const { rows: rooms, pagination } = await listHousekeepingRoomsPage(organizationId, status, optionalListPage(req.query));
        return { rooms, pagination };
    }
}
