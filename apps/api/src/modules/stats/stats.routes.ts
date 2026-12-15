import { Router, type NextFunction, type Request, type Response } from "express";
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

function handle(run: (organizationId: string) => Promise<unknown>) {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            res.status(200).json(await run((req as TenantScopedRequest).tenant.organizationId));
        } catch (err) {
            next(err);
        }
    };
}

export const statsRoutes: Router = Router();

statsRoutes.use(requireSession, requireTenantContext);

statsRoutes.get("/front-desk", handle(getFrontDeskStats));
statsRoutes.get("/today", handle(getTodayBoard));
statsRoutes.get("/guests", handle(getGuestStats));
statsRoutes.get("/staff", handle(getStaffStats));
// Money stays behind the same gate as the billing pages.
statsRoutes.get("/billing", requireBillingRead, handle(getBillingStats));
