import { Controller, Get, Header, HttpCode, Post, Put, Req, StreamableFile } from "@nestjs/common";
import type { Request } from "express";
import { UseRequestGuards } from "../../core/request-guards.js";
import { logActivity } from "../../lib/activity.js";
import { todayBusinessDate } from "../../lib/business-date.js";
import { requireSession } from "../../middlewares/require-session.js";
import { requirePermission, requireTenantContext, type TenantScopedRequest } from "../../middlewares/require-tenant-context.js";
import { staffIdParamSchema, staffListQuerySchema } from "../staff/staff.schema.js";
import { payrollAmountsSchema, payrollDraftSchema, payrollMonthSchema, payrollTransitionSchema } from "./payroll.schema.js";
import { getEmployeePayroll, listPayrollEmployees, PAYROLL_WORKFLOW, saveEmployeePayroll, transitionEmployeePayroll } from "./payroll.service.js";
import { renderPayrollReceipt } from "./payroll-receipt.js";

@Controller("api/payroll")
@UseRequestGuards(requireSession, requireTenantContext, requirePermission("payroll.view"))
export class PayrollController {
    @Get("employees")
    async list(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const month = payrollMonthSchema.parse(req.query.month ?? todayBusinessDate().slice(0, 7));
        return listPayrollEmployees(organizationId, staffListQuerySchema.parse(req.query), month);
    }

    @Get("employees/:id/:month")
    async get(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = staffIdParamSchema.parse(req.params);
        const month = payrollMonthSchema.parse(req.params.month);
        return getEmployeePayroll(organizationId, id, month);
    }

    @Get("employees/:id/:month/receipt")
    @Header("Cache-Control", "private, no-store")
    async receipt(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = staffIdParamSchema.parse(req.params);
        const month = payrollMonthSchema.parse(req.params.month);
        const { payslip } = await getEmployeePayroll(organizationId, id, month);
        return new StreamableFile(await renderPayrollReceipt(payslip), {
            type: "application/pdf",
            disposition: `attachment; filename="payroll-receipt-${month}.pdf"`,
        });
    }

    @Put("employees/:id/:month")
    @UseRequestGuards(requirePermission("payroll.manage"))
    async save(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = staffIdParamSchema.parse(req.params);
        const month = payrollMonthSchema.parse(req.params.month);
        const { revision } = payrollDraftSchema.parse(req.body);
        const slip = await saveEmployeePayroll(organizationId, id, month, payrollAmountsSchema.parse(req.body), revision);
        await logActivity(req, {
            action: "team.payroll_draft_saved",
            category: "team",
            entityId: id,
            summary: `Saved a payroll draft for ${month}`,
        });
        return slip;
    }

    @Post("employees/:id/:month/:action")
    @HttpCode(200)
    async transition(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { userId } = (req as TenantScopedRequest).session;
        const { id } = staffIdParamSchema.parse(req.params);
        const month = payrollMonthSchema.parse(req.params.month);
        const transition = payrollTransitionSchema.parse({ ...req.body, action: req.params.action });
        const workflow = PAYROLL_WORKFLOW[transition.action];
        requirePermission(workflow.permission)(req);
        const { payslip, changed } = await transitionEmployeePayroll(organizationId, id, month, transition, userId);
        if (changed) {
            await logActivity(req, {
                action: `team.payroll_${workflow.to.toLowerCase()}`,
                category: "team",
                entityId: id,
                summary: `${workflow.label} payroll for ${month}`,
            });
        }
        return payslip;
    }
}
