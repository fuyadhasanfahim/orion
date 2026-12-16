import { optionalListPage } from "../../core/pagination.js";
import { Controller, Get, Post, Patch, Delete, Req } from "@nestjs/common";
import type { Request } from "express";
import { UseRequestGuards } from "../../core/request-guards.js";
import { ScopedController } from "../../core/scoped.controller.js";
import { requirePlanFeature } from "../../middlewares/require-plan.js";
import { requireSession } from "../../middlewares/require-session.js";
import {
    requirePermission,
    requireTenantContext,
    type TenantScopedRequest,
} from "../../middlewares/require-tenant-context.js";
import { logActivity } from "../../lib/activity.js";
import {
    createRatePlanSchema,
    quoteQuerySchema,
    ratePlanIdParamSchema,
    updateRatePlanSchema,
} from "./rate-plan.schema.js";
import {
    createRatePlan,
    deleteRatePlan,
    listRatePlansPage,
    quoteStay,
    updateRatePlan,
} from "./rate-plan.service.js";
const requireRatesManage = requirePermission(
    "rates.manage",
    "Your role does not allow managing rate plans",
);

@Controller("api/rate-plans")
@UseRequestGuards(requireSession, requireTenantContext)
export class RatePlanController extends ScopedController {
    // Readable by everyone who books rooms — the form lists corporate plans.
    @Get()
    async listRatePlans(@Req() req: Request) {
        const { organizationId: org } = (req as TenantScopedRequest).tenant;
        const { rows: ratePlans, pagination } = await listRatePlansPage(org, optionalListPage(req.query));
        return { ratePlans, pagination };
    }

    @Get("quote")
    quoteStay(@Req() req: Request) {
        const { organizationId: org } = (req as TenantScopedRequest).tenant;
        return quoteStay(org, quoteQuerySchema.parse(req.query));
    }

    @Post()
    @UseRequestGuards(requireRatesManage, requirePlanFeature("ratePlans"))
    async createRatePlan(@Req() req: Request) {
        const { organizationId: org } = (req as TenantScopedRequest).tenant;
        const plan = await createRatePlan(org, createRatePlanSchema.parse(req.body));
        await logActivity(req, {
            action: "rates.plan_created",
            category: "settings",
            entityId: plan.id,
            summary: `Added rate plan "${plan.name}"`,
        });
        return plan;
    }

    @Patch(":id")
    @UseRequestGuards(requireRatesManage)
    async updateRatePlan(@Req() req: Request) {
        const { organizationId: org } = (req as TenantScopedRequest).tenant;
        const { id } = ratePlanIdParamSchema.parse(req.params);
        const plan = await updateRatePlan(org, id, updateRatePlanSchema.parse(req.body));
        await logActivity(req, {
            action: "rates.plan_updated",
            category: "settings",
            entityId: plan.id,
            summary: `Updated rate plan "${plan.name}"`,
        });
        return plan;
    }

    @Delete(":id")
    @UseRequestGuards(requireRatesManage)
    async deleteRatePlan(@Req() req: Request) {
        const { organizationId: org } = (req as TenantScopedRequest).tenant;
        const { id } = ratePlanIdParamSchema.parse(req.params);
        const { name } = await deleteRatePlan(org, id);
        await logActivity(req, {
            action: "rates.plan_deleted",
            category: "settings",
            entityId: id,
            summary: `Deleted rate plan "${name}"`,
        });
        return { ok: true };
    }
}
