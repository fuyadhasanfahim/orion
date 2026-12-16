import { optionalListPage } from "../../core/pagination.js";
import { Controller, Get, Post, Patch, Req, HttpCode } from "@nestjs/common";
import type { Request } from "express";
import { UseRequestGuards } from "../../core/request-guards.js";
import { ScopedController } from "../../core/scoped.controller.js";
import { requireSession } from "../../middlewares/require-session.js";
import {
    requireReservationMutationAccess,
    requireTenantContext,
    type TenantScopedRequest,
} from "../../middlewares/require-tenant-context.js";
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

@Controller("api/guests")
@UseRequestGuards(requireSession, requireTenantContext)
export class GuestController extends ScopedController {
    @Get()
    async listGuests(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const query = guestListQuerySchema.parse(req.query);
        const result = await listGuests(organizationId, query);
        return result;
    }

    @Get(":id")
    async getGuest(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = guestIdParamSchema.parse(req.params);
        const detail = await getGuest(organizationId, id, optionalListPage(req.query));
        return detail;
    }

    @Get(":id/duplicates")
    async guestDuplicates(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = guestIdParamSchema.parse(req.params);
        return { guests: await findDuplicateGuests(organizationId, id) };
    }

    @Patch(":id")
    @UseRequestGuards(requireReservationMutationAccess)
    async updateGuest(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = guestIdParamSchema.parse(req.params);
        const guest = await updateGuest(organizationId, id, updateGuestSchema.parse(req.body));
        await logActivity(req, {
            action: "guest.updated",
            category: "reservation",
            entityId: id,
            summary: `Updated guest profile for ${guest.name}`,
        });
        return guest;
    }

    @Post(":id/merge")
    @HttpCode(200)
    @UseRequestGuards(requireReservationMutationAccess)
    async mergeGuest(@Req() req: Request) {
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
        return result;
    }
}
