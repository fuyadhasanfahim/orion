import { Controller, Post, Req, Res, HttpCode } from "@nestjs/common";
import type { Request, Response } from "express";
import { UseRequestGuards } from "../../core/request-guards.js";
import { requestRateLimit } from "../../middlewares/rate-limit.js";
import { requireSession, type AuthedRequest } from "../../middlewares/require-session.js";
import {
    requireSettingsWrite,
    requireTenantContext,
    requireTenantMutationAccess,
    type TenantScopedRequest,
} from "../../middlewares/require-tenant-context.js";
import { setActiveHotelCookie } from "../../lib/platform-view-cookie.js";
import { logActivity } from "../../lib/activity.js";
import { createHotelSchema, quickRoomsSchema } from "./onboarding.schema.js";
import { addQuickRooms, completeOnboarding, createSelfServeHotel } from "./onboarding.service.js";

@Controller("api/onboarding")
export class OnboardingController {
    @Post("hotel")
    @UseRequestGuards(
        requireSession,
        requestRateLimit({ name: "onboarding-hotel", windowSeconds: 86_400, max: 5, by: "user" }),
    )
    async createHotel(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
        const { userId, platformRole } = (req as AuthedRequest).session;
        const result = await createSelfServeHotel(
            userId,
            platformRole,
            createHotelSchema.parse(req.body),
        );
        // Someone who already works at another hotel lands in the new one.
        setActiveHotelCookie(res, userId, result.organizationId);
        return result;
    }

    @Post("rooms")
    @UseRequestGuards(requireSession, requireTenantContext, requireTenantMutationAccess)
    async createRooms(@Req() req: Request) {
        const { tenant } = req as TenantScopedRequest;
        const result = await addQuickRooms(
            tenant.organizationId,
            tenant.subscription?.plan ?? "TRIAL",
            quickRoomsSchema.parse(req.body),
        );
        await logActivity(req, {
            action: "room.bulk_created",
            category: "room",
            summary: `Set up ${result.rooms} rooms in ${result.roomTypes} room type(s)`,
        });
        return result;
    }

    @Post("complete")
    @HttpCode(204)
    @UseRequestGuards(requireSession, requireTenantContext, requireSettingsWrite)
    async completeOnboarding(@Req() req: Request) {
        await completeOnboarding((req as TenantScopedRequest).tenant.organizationId);
    }
}
