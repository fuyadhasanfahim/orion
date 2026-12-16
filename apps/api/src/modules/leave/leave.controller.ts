import { Controller, Get, Patch, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { AppError } from "../../core/errors.js";
import { UseRequestGuards } from "../../core/request-guards.js";
import { requireSession } from "../../middlewares/require-session.js";
import {
    hasPermission,
    requirePermission,
    requireTenantContext,
    type TenantScopedRequest,
} from "../../middlewares/require-tenant-context.js";
import { staffIdParamSchema } from "../staff/staff.schema.js";
import { leaveDecisionInput, leaveRequestInput } from "./leave.schema.js";
import { decideLeave, listLeave, submitLeave } from "./leave.service.js";

function requireHotelMember(req: Request) {
    if ((req as TenantScopedRequest).tenant.access.mode !== "TENANT") {
        throw new AppError(403, "Leave requests are available to hotel members only.");
    }
}

@Controller("api/leave")
@UseRequestGuards(requireSession, requireTenantContext, requireHotelMember)
export class LeaveController {
    @Get()
    list(@Req() req: Request) {
        const { tenant, session } = req as TenantScopedRequest;
        return listLeave(
            tenant.organizationId,
            session.userId,
            hasPermission(tenant.access, "leave.apply_for_others"),
            hasPermission(tenant.access, "leave.approve"),
        );
    }

    @Post()
    submit(@Req() req: Request) {
        const { tenant, session } = req as TenantScopedRequest;
        const input = leaveRequestInput.parse(req.body);
        if (input.employeeId) requirePermission("leave.apply_for_others")(req);
        return submitLeave(tenant.organizationId, session, input);
    }

    @Patch(":id/decision")
    @UseRequestGuards(requirePermission("leave.approve"))
    decide(@Req() req: Request) {
        const { tenant, session } = req as TenantScopedRequest;
        const { id } = staffIdParamSchema.parse(req.params);
        const { status } = leaveDecisionInput.parse(req.body);
        return decideLeave(tenant.organizationId, session, id, status);
    }
}
