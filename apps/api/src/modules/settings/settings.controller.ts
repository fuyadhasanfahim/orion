import { Controller, Get, Patch, Req } from "@nestjs/common";
import type { Request } from "express";
import { UseRequestGuards } from "../../core/request-guards.js";
import { ScopedController } from "../../core/scoped.controller.js";
import { requireSession } from "../../middlewares/require-session.js";
import {
    requireTenantContext,
    requireSettingsWrite,
    type TenantScopedRequest,
} from "../../middlewares/require-tenant-context.js";
import { OWNER_ONLY_SETTINGS, updateHotelSettingsSchema } from "./settings.schema.js";
import { AppError } from "../../core/errors.js";
import { getHotelSettings, updateHotelSettings } from "./settings.service.js";
import { logActivity } from "../../lib/activity.js";

@Controller("api/settings")
@UseRequestGuards(requireSession, requireTenantContext)
export class SettingsController extends ScopedController {
    // Readable by every member (the front desk needs check-in/out times and
    // rates); only OWNER/ADMIN change them.
    @Get("hotel")
    async getHotelSettings(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        return await getHotelSettings(organizationId);
    }

    @Patch("hotel")
    @UseRequestGuards(requireSettingsWrite)
    async updateHotelSettings(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { access } = (req as TenantScopedRequest).tenant;
        const input = updateHotelSettingsSchema.parse(req.body);
        // An admin must not be able to raise their own discount limit.
        if (
            OWNER_ONLY_SETTINGS.some((k) => k in input && input[k] !== undefined) &&
            !(access.mode === "TENANT" && access.role === "OWNER")
        ) {
            throw new AppError(403, "Only the hotel owner can change fraud controls");
        }
        const saved = await updateHotelSettings(organizationId, input);
        const LABELS: Record<string, string> = {
            vatRate: "VAT",
            serviceChargeRate: "service charge",
            vatRegistrationNo: "BIN",
            checkInTime: "check-in time",
            checkOutTime: "check-out time",
            notifyGuestEmail: "guest email confirmations",
            notifyGuestSms: "guest SMS confirmations",
            maxDiscountPercent: "discount limit",
            cashVarianceThreshold: "cash variance alert threshold",
        };
        await logActivity(req, {
            action: "settings.updated",
            category: "settings",
            summary: `Updated hotel settings (${Object.keys(input)
                .map((k) => LABELS[k] ?? k)
                .join(", ")})`,
            metadata: input,
        });
        return saved;
    }
}
