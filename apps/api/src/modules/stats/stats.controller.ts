import { Controller, Get, Req } from "@nestjs/common";
import type { Request } from "express";
import { UseRequestGuards } from "../../core/request-guards.js";
import { ScopedController } from "../../core/scoped.controller.js";
import { requireSession } from "../../middlewares/require-session.js";
import {
    requireBillingRead,
    requireTenantContext,
    type TenantScopedRequest,
} from "../../middlewares/require-tenant-context.js";
import {
    getBillingStats,
    getFrontDeskStats,
    getGuestStats,
    getStaffStats,
    getTodayBoard,
} from "./stats.service.js";

@Controller("api/stats")
@UseRequestGuards(requireSession, requireTenantContext)
export class StatsController extends ScopedController {
    @Get("front-desk")
    getFrontDeskStats(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        return getFrontDeskStats(organizationId);
    }

    @Get("today")
    getTodayBoard(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        return getTodayBoard(organizationId);
    }

    @Get("guests")
    getGuestStats(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        return getGuestStats(organizationId);
    }

    @Get("staff")
    getStaffStats(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        return getStaffStats(organizationId);
    }

    // Money stays behind the same gate as the billing pages.
    @Get("billing")
    @UseRequestGuards(requireBillingRead)
    getBillingStats(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        return getBillingStats(organizationId);
    }
}
