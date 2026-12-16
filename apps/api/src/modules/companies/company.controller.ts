import { optionalListPage } from "../../core/pagination.js";
import { Controller, Get, Post, Patch, Req, HttpCode } from "@nestjs/common";
import type { Request } from "express";
import { UseRequestGuards } from "../../core/request-guards.js";
import { ScopedController } from "../../core/scoped.controller.js";
import { requirePlanFeature } from "../../middlewares/require-plan.js";
import { requireSession } from "../../middlewares/require-session.js";
import {
    requireBillingRead,
    requireBillingVoid,
    requireBillingWrite,
    requireTenantContext,
    type TenantScopedRequest,
} from "../../middlewares/require-tenant-context.js";
import { logActivity } from "../../lib/activity.js";
import {
    companyIdParamSchema,
    companyPaymentParamSchema,
    companyPaymentSchema,
    createCompanySchema,
    updateCompanySchema,
    voidSchema,
} from "./company.schema.js";
import {
    createCompany,
    getCompanyStatement,
    listCompaniesPage,
    recordCompanyPayment,
    updateCompany,
    voidCompanyPayment,
} from "./company.service.js";
const taka = (amount: string) =>
    `৳${Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;

@Controller("api/companies")
@UseRequestGuards(requireSession, requireTenantContext, requireBillingRead)
export class CompanyController extends ScopedController {
    @Get()
    async listCompanies(@Req() req: Request) {
        const { organizationId: org } = (req as TenantScopedRequest).tenant;
        const { rows: companies, pagination } = await listCompaniesPage(org, optionalListPage(req.query));
        return { companies, pagination };
    }

    @Get(":id")
    getCompanyStatement(@Req() req: Request) {
        const { organizationId: org } = (req as TenantScopedRequest).tenant;
        return getCompanyStatement(org, companyIdParamSchema.parse(req.params).id);
    }

    @Post()
    @UseRequestGuards(requireBillingWrite, requirePlanFeature("cityLedger"))
    async createCompany(@Req() req: Request) {
        const { organizationId: org } = (req as TenantScopedRequest).tenant;
        const company = await createCompany(org, createCompanySchema.parse(req.body));
        await logActivity(req, {
            action: "billing.company_created",
            category: "billing",
            entityId: company.id,
            summary: `Opened a company account for ${company.name}`,
        });
        return company;
    }

    @Patch(":id")
    @UseRequestGuards(requireBillingWrite)
    async updateCompany(@Req() req: Request) {
        const { organizationId: org } = (req as TenantScopedRequest).tenant;
        const { id } = companyIdParamSchema.parse(req.params);
        const company = await updateCompany(org, id, updateCompanySchema.parse(req.body));
        await logActivity(req, {
            action: "billing.company_updated",
            category: "billing",
            entityId: id,
            summary: `Updated ${company.name}'s company account`,
        });
        return company;
    }

    @Post(":id/payments")
    @UseRequestGuards(requireBillingWrite)
    async recordCompanyPayment(@Req() req: Request) {
        const { organizationId: org } = (req as TenantScopedRequest).tenant;
        const { userId } = (req as TenantScopedRequest).session;
        const { id } = companyIdParamSchema.parse(req.params);
        const input = companyPaymentSchema.parse(req.body);
        const { companyName } = await recordCompanyPayment(org, id, userId, input);
        await logActivity(req, {
            action: "billing.company_payment",
            category: "billing",
            entityId: id,
            summary: `Received ${taka(input.amount)} from ${companyName} (${input.method.toLowerCase().replace("_", " ")})`,
        });
        return getCompanyStatement(org, id);
    }

    @Post(":id/payments/:paymentId/void")
    @HttpCode(200)
    @UseRequestGuards(requireBillingVoid)
    async voidCompanyPayment(@Req() req: Request) {
        const { organizationId: org } = (req as TenantScopedRequest).tenant;
        const { userId } = (req as TenantScopedRequest).session;
        const { id, paymentId } = companyPaymentParamSchema.parse(req.params);
        const { reason } = voidSchema.parse(req.body);
        const { companyName, amount } = await voidCompanyPayment(
            org,
            id,
            paymentId,
            userId,
            reason,
        );
        await logActivity(req, {
            action: "billing.company_payment_voided",
            category: "billing",
            entityId: id,
            summary: `Voided ${companyName}'s payment of ${taka(amount)} — ${reason}`,
        });
        return getCompanyStatement(org, id);
    }
}
