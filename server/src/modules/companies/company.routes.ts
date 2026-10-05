import { requirePlanFeature } from "../../middlewares/require-plan.js";
import { Router, type NextFunction, type Request, type Response } from "express";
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
    listCompanies,
    recordCompanyPayment,
    updateCompany,
    voidCompanyPayment,
} from "./company.service.js";

function handle(
    status: number,
    run: (ctx: { org: string; userId: string; req: Request }) => Promise<unknown>,
) {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            const scoped = req as TenantScopedRequest;
            res.status(status).json(
                await run({
                    org: scoped.tenant.organizationId,
                    userId: scoped.session.userId,
                    req,
                }),
            );
        } catch (err) {
            next(err);
        }
    };
}

const taka = (amount: string) =>
    `৳${Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;

export const companyRoutes: Router = Router();

// Company accounts are billing: same gates as folios.
companyRoutes.use(requireSession, requireTenantContext, requireBillingRead);

companyRoutes.get(
    "/",
    handle(200, async ({ org }) => ({ companies: await listCompanies(org) })),
);
companyRoutes.get(
    "/:id",
    handle(200, ({ org, req }) =>
        getCompanyStatement(org, companyIdParamSchema.parse(req.params).id),
    ),
);
companyRoutes.post(
    "/",
    requireBillingWrite,
    requirePlanFeature("cityLedger"),
    handle(201, async ({ org, req }) => {
        const company = await createCompany(org, createCompanySchema.parse(req.body));
        await logActivity(req, {
            action: "billing.company_created",
            category: "billing",
            entityId: company.id,
            summary: `Opened a company account for ${company.name}`,
        });
        return company;
    }),
);
companyRoutes.patch(
    "/:id",
    requireBillingWrite,
    handle(200, async ({ org, req }) => {
        const { id } = companyIdParamSchema.parse(req.params);
        const company = await updateCompany(org, id, updateCompanySchema.parse(req.body));
        await logActivity(req, {
            action: "billing.company_updated",
            category: "billing",
            entityId: id,
            summary: `Updated ${company.name}'s company account`,
        });
        return company;
    }),
);
companyRoutes.post(
    "/:id/payments",
    requireBillingWrite,
    handle(201, async ({ org, userId, req }) => {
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
    }),
);
companyRoutes.post(
    "/:id/payments/:paymentId/void",
    requireBillingVoid,
    handle(200, async ({ org, userId, req }) => {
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
    }),
);
