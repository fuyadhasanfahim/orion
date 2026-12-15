import { Router } from "express";
import { requireSession } from "../../middlewares/require-session.js";
import {
    requirePermission,
    requireTenantContextAllowLapsed,
    type TenantScopedRequest,
} from "../../middlewares/require-tenant-context.js";
import { rateLimit } from "../../middlewares/rate-limit.js";
import { logActivity } from "../../lib/activity.js";
import { paymentRequestIdParamSchema, submitPaymentRequestSchema } from "./subscription.schema.js";
import { getHotelSubscription, submitPaymentRequest, withdrawPaymentRequest } from "./subscription.service.js";

// The hotel's own subscription page. Reachable even when the subscription has
// lapsed or been cancelled — that's how a hotel pays to get back in.
export const subscriptionRoutes: Router = Router();

subscriptionRoutes.use(requireSession, requireTenantContextAllowLapsed);

const canPay = requirePermission("settings.manage", "Only the owner or an admin can manage the subscription");

subscriptionRoutes.get("/", async (req, res, next) => {
    try {
        res.status(200).json(await getHotelSubscription((req as TenantScopedRequest).tenant.organizationId));
    } catch (err) {
        next(err);
    }
});

subscriptionRoutes.post(
    "/requests",
    canPay,
    rateLimit({ name: "subscription-request", windowSeconds: 3600, max: 10, by: "tenant" }),
    async (req, res, next) => {
        try {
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
            res.status(201).json(request);
        } catch (err) {
            next(err);
        }
    },
);

subscriptionRoutes.delete("/requests/:id", canPay, async (req, res, next) => {
    try {
        const { tenant, session } = req as TenantScopedRequest;
        await withdrawPaymentRequest(tenant.organizationId, paymentRequestIdParamSchema.parse(req.params).id, session.userId);
        res.status(204).end();
    } catch (err) {
        next(err);
    }
});
