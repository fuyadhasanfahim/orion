import { Controller, Get, Req } from "@nestjs/common";
import type { Request } from "express";
import { UseRequestGuards } from "../../core/request-guards.js";
import { ScopedController } from "../../core/scoped.controller.js";
import { heavyReadRateLimit } from "../../middlewares/rate-limit.js";
import { requireSession } from "../../middlewares/require-session.js";
import {
    requireReportsRead,
    requireTenantContextReadable,
    type TenantScopedRequest,
} from "../../middlewares/require-tenant-context.js";
import { activityQuerySchema, reportRangeSchema } from "./reports.schema.js";
import { getReportSummary, listActivity, listActivityActors } from "./reports.service.js";

@Controller("api/reports")
@UseRequestGuards(
    requireSession,
    requireTenantContextReadable,
    requireReportsRead,
    heavyReadRateLimit,
)
export class ReportsController extends ScopedController {
    @Get("summary")
    getReportSummary(@Req() req: Request) {
        const { organizationId: org } = (req as TenantScopedRequest).tenant;
        return getReportSummary(org, reportRangeSchema.parse(req.query));
    }

    @Get("activity")
    listActivity(@Req() req: Request) {
        const { organizationId: org } = (req as TenantScopedRequest).tenant;
        return listActivity(org, activityQuerySchema.parse(req.query));
    }

    @Get("activity/actors")
    async listActivityActors(@Req() req: Request) {
        const { organizationId: org } = (req as TenantScopedRequest).tenant;
        return { actors: await listActivityActors(org) };
    }
}
