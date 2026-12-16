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
import { pendingLeaveSummary } from "../leave/leave.service.js";

@Controller("api/notifications")
@UseRequestGuards(requireSession, requireTenantContextReadable)
export class NotificationController extends ScopedController {
    @Get()
    async listAlerts(@Req() req: Request) {
        const { tenant, session } = req as TenantScopedRequest;
        const canApproveLeave =
            tenant.access.mode === "TENANT" && hasPermission(tenant.access, "leave.approve");
        const [alerts, leave] = await Promise.all([
            listAlerts(tenant.organizationId, session.userId, {
                frontDesk: hasPermission(tenant.access, "reservations.manage"),
                billing: hasPermission(tenant.access, "billing.view"),
                tasks: hasPermission(tenant.access, "tasks.manage"),
                oversight: hasPermission(tenant.access, "reports.view"),
                subscription:
                    tenant.access.mode === "TENANT" &&
                    hasPermission(tenant.access, "settings.manage")
                        ? (tenant.subscription ?? null)
                        : null,
            }),
            canApproveLeave ? pendingLeaveSummary(tenant.organizationId) : null,
        ]);
        if (leave?.count && leave.latestId) {
            alerts.unshift({
                id: `leave-pending:${tenant.organizationId}:${leave.latestId}:${leave.count}`,
                severity: "info",
                title:
                    leave.count === 1
                        ? "1 leave request pending"
                        : `${leave.count} leave requests pending`,
                detail: "Review leave requests waiting for a decision.",
                href: "/leave?view=pending",
            });
        }
        return { alerts, leavePendingCount: leave?.count ?? 0 };
    }
}
