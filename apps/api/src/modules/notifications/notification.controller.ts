import { Controller, Get, Req } from "@nestjs/common";
import type { Request } from "express";
import { UseRequestGuards } from "../../core/request-guards.js";
import { ScopedController } from "../../core/scoped.controller.js";
import { requireSession } from "../../middlewares/require-session.js";
import {
    hasPermission,
    requireTenantContextReadable,
    type TenantScopedRequest,
} from "../../middlewares/require-tenant-context.js";
import { listAlerts } from "./alerts.service.js";

@Controller("api/notifications")
@UseRequestGuards(requireSession, requireTenantContextReadable)
export class NotificationController extends ScopedController {
    @Get()
    async listAlerts(@Req() req: Request) {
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
        return { alerts };
    }
}
