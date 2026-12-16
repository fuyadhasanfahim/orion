import { Controller, Get, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { UseRequestGuards } from "../../core/request-guards.js";
import { logActivity } from "../../lib/activity.js";
import { requireSession } from "../../middlewares/require-session.js";
import { requirePermission, requireTenantContext, type TenantScopedRequest } from "../../middlewares/require-tenant-context.js";
import { reportRangeSchema } from "../reports/reports.schema.js";
import { staffListQuerySchema } from "../staff/staff.schema.js";
import { expenseInputSchema } from "./accounting.schema.js";
import { getAccountingOverview, listOperatingExpenses, recordOperatingExpense } from "./accounting.service.js";

@Controller("api/accounting")
@UseRequestGuards(requireSession, requireTenantContext, requirePermission("accounting.view"))
export class AccountingController {
    @Get("overview")
    overview(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        return getAccountingOverview(organizationId, reportRangeSchema.parse(req.query));
    }

    @Get("expenses")
    listExpenses(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { page, pageSize } = staffListQuerySchema.parse(req.query);
        return listOperatingExpenses(organizationId, reportRangeSchema.parse(req.query), page, pageSize);
    }

    @Post("expenses")
    @UseRequestGuards(requirePermission("accounting.manage"))
    async recordExpense(@Req() req: Request) {
        const { tenant: { organizationId }, session: { userId } } = req as TenantScopedRequest;
        const { expense, created } = await recordOperatingExpense(organizationId, userId, expenseInputSchema.parse(req.body));
        if (created) {
            await logActivity(req, {
                action: "accounting.expense_recorded",
                category: "billing",
                entityId: expense.id,
                summary: `Recorded an operating expense for ${expense.paidOn}`,
            });
        }
        return expense;
    }
}
