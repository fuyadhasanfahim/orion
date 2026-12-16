import { optionalListPage } from "../../core/pagination.js";
import { Controller, Get, Post, Delete, Req, HttpCode } from "@nestjs/common";
import type { Request } from "express";
import { UseRequestGuards } from "../../core/request-guards.js";
import { ScopedController } from "../../core/scoped.controller.js";
import { requestRateLimit } from "../../middlewares/rate-limit.js";
import { requireSession } from "../../middlewares/require-session.js";
import {
    requirePermission,
    requireTenantContextAllowLapsed,
    type TenantScopedRequest,
} from "../../middlewares/require-tenant-context.js";
import { logActivity } from "../../lib/activity.js";
import { paymentRequestIdParamSchema, submitPaymentRequestSchema } from "./subscription.schema.js";
import {
    getHotelSubscription,
    submitPaymentRequest,
    withdrawPaymentRequest,
} from "./subscription.service.js";
const canPay = requirePermission(
    "settings.manage",
    "Only the owner or an admin can manage the subscription",
);

@Controller("api/subscription")
@UseRequestGuards(requireSession, requireTenantContextAllowLapsed)
export class SubscriptionController extends ScopedController {
    @Get()
    async getHotelSubscription(@Req() req: Request) {
        return getHotelSubscription(
            (req as TenantScopedRequest).tenant.organizationId,
            optionalListPage({ page: req.query.requestPage, pageSize: req.query.requestPageSize }),
            optionalListPage({ page: req.query.paymentPage, pageSize: req.query.paymentPageSize }),
        );
    }

    @Post("requests")
    @UseRequestGuards(
        canPay,
        requestRateLimit({
            name: "subscription-request",
            windowSeconds: 3600,
            max: 10,
            by: "tenant",
        }),
    )
    async submitPaymentRequest(@Req() req: Request) {
        const { tenant, session } = req as TenantScopedRequest;
        const request = await submitPaymentRequest(
            tenant.organizationId,
            session.userId,
            submitPaymentRequestSchema.parse(req.body),
        );
        await logActivity(req, {
            action: "subscription.payment_submitted",
            category: "settings",
            summary: `Submitted an Orion payment for review (${request.method} ${request.reference}, Tk ${request.amount})`,
        });
        return request;
    }

    @Delete("requests/:id")
    @HttpCode(204)
    @UseRequestGuards(canPay)
    async withdrawPaymentRequest(@Req() req: Request) {
        const { tenant, session } = req as TenantScopedRequest;
        await withdrawPaymentRequest(
            tenant.organizationId,
            paymentRequestIdParamSchema.parse(req.params).id,
            session.userId,
        );
    }
}
