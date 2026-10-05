import { Router, type NextFunction, type Request, type Response } from "express";
import { requireSession } from "../../middlewares/require-session.js";
import {
    hasPermission,
    requireTenantContextReadable,
    type TenantScopedRequest,
} from "../../middlewares/require-tenant-context.js";
import { listAlerts } from "./alerts.service.js";

export const notificationRoutes: Router = Router();

notificationRoutes.use(requireSession, requireTenantContextReadable);

notificationRoutes.get("/", async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { tenant, session } = req as TenantScopedRequest;
        const alerts = await listAlerts(tenant.organizationId, session.userId, {
            frontDesk: hasPermission(tenant.access, "reservations.manage"),
            billing: hasPermission(tenant.access, "billing.view"),
            tasks: hasPermission(tenant.access, "tasks.manage"),
            oversight: hasPermission(tenant.access, "reports.view"),
            subscription:
                tenant.access.mode === "TENANT" && hasPermission(tenant.access, "settings.manage")
                    ? (tenant.subscription ?? null)
                    : null,
        });
        res.status(200).json({ alerts });
    } catch (err) {
        next(err);
    }
});
