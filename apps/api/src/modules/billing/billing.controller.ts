import type { NextFunction, Request, Response } from "express";
import {
    chargeParamSchema,
    createChargeSchema,
    createPaymentSchema,
    invoiceIdParamSchema,
    paymentParamSchema,
    reservationIdParamSchema,
    voidSchema,
    discountSchema,
    paymentIdParamSchema,
    emailInvoiceSchema,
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
    applyDiscount,
    voidInvoice,
    getReceipt,
    emailInvoice,
} from "./billing.service.js";
import { hasPermission, type TenantScopedRequest } from "../../middlewares/require-tenant-context.js";
import { logActivity, type ActivityEntry } from "../../lib/activity.js";
import type { Folio } from "./billing.types.js";

const money = (amount: string) =>
    `৳${Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;
const METHOD_LABEL: Record<string, string> = {
    CASH: "cash",
    BKASH: "bKash",
    NAGAD: "Nagad",
    ROCKET: "Rocket",
    CARD: "card",
    BANK_TRANSFER: "bank transfer",
    CITY_LEDGER: "company account",
};
const who = (f: Folio) => `${f.reservation.guestName} (room ${f.reservation.roomNumber})`;
const latest = <T extends { voided: unknown }>(rows: T[]) => rows[rows.length - 1]!;

type Handler = (req: Request, res: Response, next: NextFunction) => Promise<void>;

// Every billing handler has the same shape: resolve tenant + user, run one
// service call, reply. This keeps each one to its actual differences.
function handle<T>(
    status: number,
    run: (ctx: { organizationId: string; userId: string; req: Request }) => Promise<T>,
    // For mutations: what to write to the activity log once it succeeded.
    activity?: (result: T, req: Request) => ActivityEntry,
): Handler {
    return async (req, res, next) => {
        try {
            const scoped = req as TenantScopedRequest;
            const body = await run({
                organizationId: scoped.tenant.organizationId,
                userId: scoped.session.userId,
                req,
            });
            if (activity) await logActivity(req, activity(body, req));
            res.status(status).json(body);
        } catch (err) {
            next(err);
        }
    };
}

export const getFolioHandler = handle(200, ({ organizationId, req }) =>
    getFolio(organizationId, reservationIdParamSchema.parse(req.params).id),
);

export const postChargeHandler = handle(
    201,
    ({ organizationId, userId, req }) =>
        postCharge(
            organizationId,
            reservationIdParamSchema.parse(req.params).id,
            userId,
            createChargeSchema.parse(req.body),
        ),
    (f) => {
        const c = latest(f.charges);
        return {
            action: "billing.charge_posted",
            category: "billing",
            entityId: f.reservation.id,
            summary: `Posted ${c.description} (${money(c.amount)}) to ${who(f)}`,
            metadata: { amount: c.amount, category: c.category },
        };
    },
);

export const voidChargeHandler = handle(
    200,
    ({ organizationId, userId, req }) => {
        const { id, chargeId } = chargeParamSchema.parse(req.params);
        return voidCharge(organizationId, id, chargeId, userId, voidSchema.parse(req.body).reason);
    },
    (f, req) => {
        const c = f.charges.find((x) => x.id === chargeParamSchema.parse(req.params).chargeId)!;
        return {
            action: "billing.charge_voided",
            category: "billing",
            entityId: f.reservation.id,
            summary: `Voided ${c.description} (${money(c.amount)}) for ${who(f)}: ${c.voided?.reason ?? ""}`,
            metadata: { amount: c.amount },
        };
    },
);

export const recordPaymentHandler = handle(
    201,
    ({ organizationId, userId, req }) =>
        recordPayment(
            organizationId,
            reservationIdParamSchema.parse(req.params).id,
            userId,
            createPaymentSchema.parse(req.body),
        ),
    (f) => {
        const p = latest(f.payments);
        const refund = p.type === "REFUND";
        return {
            action: refund ? "billing.refund_recorded" : "billing.payment_recorded",
            category: "billing",
            entityId: f.reservation.id,
            summary: `${refund ? "Refunded" : "Received"} ${money(p.amount)} via ${METHOD_LABEL[p.method] ?? p.method} — ${who(f)}`,
            metadata: { amount: p.amount, method: p.method, type: p.type },
        };
    },
);

export const voidPaymentHandler = handle(
    200,
    ({ organizationId, userId, req }) => {
        const { id, paymentId } = paymentParamSchema.parse(req.params);
        return voidPayment(
            organizationId,
            id,
            paymentId,
            userId,
            voidSchema.parse(req.body).reason,
        );
    },
    (f, req) => {
        const p = f.payments.find((x) => x.id === paymentParamSchema.parse(req.params).paymentId)!;
        return {
            action: "billing.payment_voided",
            category: "billing",
            entityId: f.reservation.id,
            summary: `Voided a ${money(p.amount)} ${p.type.toLowerCase()} for ${who(f)}: ${p.voided?.reason ?? ""}`,
            metadata: { amount: p.amount },
        };
    },
);

export const issueInvoiceHandler = handle(
    201,
    ({ organizationId, userId, req }) =>
        issueInvoice(organizationId, reservationIdParamSchema.parse(req.params).id, userId),
    (f) => ({
        action: "billing.invoice_issued",
        category: "billing",
        entityId: f.reservation.id,
        summary: `Issued invoice ${f.invoice!.number} (${money(f.totals.total)}) to ${who(f)}`,
        metadata: { number: f.invoice!.number, total: f.totals.total },
    }),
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

export const applyDiscountHandler = handle(
    201,
    ({ organizationId, userId, req }) =>
        applyDiscount(
            organizationId,
            reservationIdParamSchema.parse(req.params).id,
            userId,
            discountSchema.parse(req.body),
            hasPermission((req as TenantScopedRequest).tenant.access, "billing.discount_override"),
        ),
    (f) => {
        const d = latest(f.charges);
        return {
            action: "billing.discount_applied",
            category: "billing",
            entityId: f.reservation.id,
            summary: `${d.description} (${money(d.amount.replace("-", ""))}) for ${who(f)}${f.discountOverLimit ? " — above the hotel's discount limit" : ""}`,
            metadata: { amount: d.amount, overLimit: f.discountOverLimit },
        };
    },
);

export const voidInvoiceHandler = handle(
    200,
    ({ organizationId, userId, req }) =>
        voidInvoice(
            organizationId,
            invoiceIdParamSchema.parse(req.params).id,
            userId,
            voidSchema.parse(req.body).reason,
        ),
    (inv, req) => ({
        action: "billing.invoice_voided",
        category: "billing",
        entityId: inv.reservationId,
        summary: `Voided invoice ${inv.number} for ${inv.guestName}: ${voidSchema.parse(req.body).reason}`,
        metadata: { number: inv.number },
    }),
);

export const getReceiptHandler = handle(200, ({ organizationId, req }) =>
    getReceipt(organizationId, paymentIdParamSchema.parse(req.params).id),
);

export const emailInvoiceHandler = handle(
    200,
    ({ organizationId, req }) =>
        emailInvoice(
            organizationId,
            invoiceIdParamSchema.parse(req.params).id,
            emailInvoiceSchema.parse(req.body ?? {}).to,
        ),
    (sent) => ({
        action: "billing.invoice_emailed",
        category: "billing",
        entityId: sent.reservationId,
        summary: `Emailed invoice ${sent.number} to ${sent.to}`,
    }),
);
