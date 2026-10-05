import { heavyReadRateLimit } from "../../middlewares/rate-limit.js";
import { Router, type NextFunction, type Request, type Response } from "express";
import { requireSession } from "../../middlewares/require-session.js";
import {
    requireReportsRead,
    requireTenantContextReadable,
    type TenantScopedRequest,
} from "../../middlewares/require-tenant-context.js";
import { activityQuerySchema, reportRangeSchema } from "./reports.schema.js";
import { getReportSummary, listActivity, listActivityActors } from "./reports.service.js";

function handle(run: (organizationId: string, req: Request) => Promise<unknown>) {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            res.status(200).json(
                await run((req as TenantScopedRequest).tenant.organizationId, req),
            );
        } catch (err) {
            next(err);
        }
    };
}

export const reportsRoutes: Router = Router();

reportsRoutes.use(requireSession, requireTenantContextReadable, requireReportsRead, heavyReadRateLimit);

reportsRoutes.get(
    "/summary",
    handle((org, req) => getReportSummary(org, reportRangeSchema.parse(req.query))),
);
reportsRoutes.get(
    "/activity",
    handle((org, req) => listActivity(org, activityQuerySchema.parse(req.query))),
);
reportsRoutes.get(
    "/activity/actors",
    handle(async (org) => ({ actors: await listActivityActors(org) })),
);
