import type { NextFunction, Request, Response } from "express";
import {
    chargeParamSchema,
    createChargeSchema,
    createPaymentSchema,
    invoiceIdParamSchema,
    paymentParamSchema,
    reservationIdParamSchema,
    voidSchema,
} from "./billing.schema.js";
import {
    getFolio,
    getInvoice,
    issueInvoice,
    listInvoices,
    listOpenFolios,
    postCharge,
    recordPayment,
    voidCharge,
    voidPayment,
} from "./billing.service.js";
import type { TenantScopedRequest } from "../../middlewares/require-tenant-context.js";

type Handler = (req: Request, res: Response, next: NextFunction) => Promise<void>;

// Every billing handler has the same shape: resolve tenant + user, run one
// service call, reply. This keeps each one to its actual differences.
function handle(
    status: number,
    run: (ctx: { organizationId: string; userId: string; req: Request }) => Promise<unknown>,
): Handler {
    return async (req, res, next) => {
        try {
            const scoped = req as TenantScopedRequest;
            const body = await run({
                organizationId: scoped.tenant.organizationId,
                userId: scoped.session.userId,
                req,
            });
            res.status(status).json(body);
        } catch (err) {
            next(err);
        }
    };
}

export const getFolioHandler = handle(200, ({ organizationId, req }) =>
    getFolio(organizationId, reservationIdParamSchema.parse(req.params).id),
);

export const postChargeHandler = handle(201, ({ organizationId, userId, req }) =>
    postCharge(
        organizationId,
        reservationIdParamSchema.parse(req.params).id,
        userId,
        createChargeSchema.parse(req.body),
    ),
);

export const voidChargeHandler = handle(200, ({ organizationId, userId, req }) => {
    const { id, chargeId } = chargeParamSchema.parse(req.params);
    return voidCharge(organizationId, id, chargeId, userId, voidSchema.parse(req.body).reason);
});

export const recordPaymentHandler = handle(201, ({ organizationId, userId, req }) =>
    recordPayment(
        organizationId,
        reservationIdParamSchema.parse(req.params).id,
        userId,
        createPaymentSchema.parse(req.body),
    ),
);

export const voidPaymentHandler = handle(200, ({ organizationId, userId, req }) => {
    const { id, paymentId } = paymentParamSchema.parse(req.params);
    return voidPayment(organizationId, id, paymentId, userId, voidSchema.parse(req.body).reason);
});

export const issueInvoiceHandler = handle(201, ({ organizationId, userId, req }) =>
    issueInvoice(organizationId, reservationIdParamSchema.parse(req.params).id, userId),
);

export const listInvoicesHandler = handle(200, async ({ organizationId }) => ({
    invoices: await listInvoices(organizationId),
}));

export const getInvoiceHandler = handle(200, ({ organizationId, req }) =>
    getInvoice(organizationId, invoiceIdParamSchema.parse(req.params).id),
);

export const listOpenFoliosHandler = handle(200, async ({ organizationId }) => ({
    folios: await listOpenFolios(organizationId),
}));
