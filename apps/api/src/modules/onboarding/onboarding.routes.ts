import { Router } from "express";
import { requireSession, type AuthedRequest } from "../../middlewares/require-session.js";
import {
    requireSettingsWrite,
    requireTenantContext,
    requireTenantMutationAccess,
    type TenantScopedRequest,
} from "../../middlewares/require-tenant-context.js";
import { rateLimit } from "../../middlewares/rate-limit.js";
import { setActiveHotelCookie } from "../../lib/platform-view-cookie.js";
import { logActivity } from "../../lib/activity.js";
import { createHotelSchema, quickRoomsSchema } from "./onboarding.schema.js";
import { addQuickRooms, completeOnboarding, createSelfServeHotel } from "./onboarding.service.js";

export const onboardingRoutes: Router = Router();

onboardingRoutes.post(
    "/hotel",
    requireSession,
    rateLimit({ name: "onboarding-hotel", windowSeconds: 86_400, max: 5, by: "user" }),
    async (req, res, next) => {
        try {
            const { userId, platformRole } = (req as AuthedRequest).session;
            const result = await createSelfServeHotel(userId, platformRole, createHotelSchema.parse(req.body));
            // Someone who already works at another hotel lands in the new one.
            setActiveHotelCookie(res, userId, result.organizationId);
            res.status(201).json(result);
        } catch (err) {
            next(err);
        }
    },
);

onboardingRoutes.post("/rooms", requireSession, requireTenantContext, requireTenantMutationAccess, async (req, res, next) => {
    try {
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
        res.status(201).json(result);
    } catch (err) {
        next(err);
    }
});

onboardingRoutes.post("/complete", requireSession, requireTenantContext, requireSettingsWrite, async (req, res, next) => {
    try {
        await completeOnboarding((req as TenantScopedRequest).tenant.organizationId);
        res.status(204).end();
    } catch (err) {
        next(err);
    }
});
