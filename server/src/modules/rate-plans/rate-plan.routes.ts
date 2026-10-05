import { requirePlanFeature } from "../../middlewares/require-plan.js";
import { Router, type NextFunction, type Request, type Response } from "express";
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
    listRatePlans,
    quoteStay,
    updateRatePlan,
} from "./rate-plan.service.js";

const requireRatesManage = requirePermission(
    "rates.manage",
    "Your role does not allow managing rate plans",
);

function handle(status: number, run: (organizationId: string, req: Request) => Promise<unknown>) {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            res.status(status).json(
                await run((req as TenantScopedRequest).tenant.organizationId, req),
            );
        } catch (err) {
            next(err);
        }
    };
}

export const ratePlanRoutes: Router = Router();

ratePlanRoutes.use(requireSession, requireTenantContext);

// Readable by everyone who books rooms — the form lists corporate plans.
ratePlanRoutes.get(
    "/",
    handle(200, async (org) => ({ ratePlans: await listRatePlans(org) })),
);
ratePlanRoutes.get(
    "/quote",
    handle(200, (org, req) => quoteStay(org, quoteQuerySchema.parse(req.query))),
);
ratePlanRoutes.post(
    "/",
    requireRatesManage,
    requirePlanFeature("ratePlans"),
    handle(201, async (org, req) => {
        const plan = await createRatePlan(org, createRatePlanSchema.parse(req.body));
        await logActivity(req, {
            action: "rates.plan_created",
            category: "settings",
            entityId: plan.id,
            summary: `Added rate plan "${plan.name}"`,
        });
        return plan;
    }),
);
ratePlanRoutes.patch(
    "/:id",
    requireRatesManage,
    handle(200, async (org, req) => {
        const { id } = ratePlanIdParamSchema.parse(req.params);
        const plan = await updateRatePlan(org, id, updateRatePlanSchema.parse(req.body));
        await logActivity(req, {
            action: "rates.plan_updated",
            category: "settings",
            entityId: plan.id,
            summary: `Updated rate plan "${plan.name}"`,
        });
        return plan;
    }),
);
ratePlanRoutes.delete(
    "/:id",
    requireRatesManage,
    handle(200, async (org, req) => {
        const { id } = ratePlanIdParamSchema.parse(req.params);
        const { name } = await deleteRatePlan(org, id);
        await logActivity(req, {
            action: "rates.plan_deleted",
            category: "settings",
            entityId: id,
            summary: `Deleted rate plan "${name}"`,
        });
        return { ok: true };
    }),
);
