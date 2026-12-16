import { optionalListPage } from "../../core/pagination.js";
import { Controller, Get, Post, Req, HttpCode } from "@nestjs/common";
import type { Request } from "express";
import { UseRequestGuards } from "../../core/request-guards.js";
import { ScopedController } from "../../core/scoped.controller.js";
import { requireSession } from "../../middlewares/require-session.js";
import {
    requireBillingRead,
    requireBillingVoid,
    requireBillingWrite,
    requireBillingDiscount,
    requireTenantContext,
    hasPermission,
    type TenantScopedRequest,
} from "../../middlewares/require-tenant-context.js";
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
    listInvoicesPage,
    listOpenFoliosPage,
    postCharge,
    recordPayment,
    voidCharge,
    voidPayment,
    applyDiscount,
    voidInvoice,
    getReceipt,
    emailInvoice,
} from "./billing.service.js";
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

// Record activity after a successful mutation, using the returned billing data.
async function runBillingAction<T>(
    req: Request,
    run: (ctx: { organizationId: string; userId: string; req: Request }) => Promise<T>,
    activity?: (result: T, req: Request) => ActivityEntry,
): Promise<T> {
    const { tenant, session } = req as TenantScopedRequest;
    const result = await run({
        organizationId: tenant.organizationId,
        userId: session.userId,
        req,
    });
    if (activity) await logActivity(req, activity(result, req));
    return result;
}

@Controller("api/billing")
@UseRequestGuards(requireSession, requireTenantContext, requireBillingRead)
export class BillingController extends ScopedController {
    @Get("reservations/:id/folio")
    getFolio(@Req() req: Request) {
        return runBillingAction(req, ({ organizationId, req }) =>
            getFolio(organizationId, reservationIdParamSchema.parse(req.params).id),
        );
    }

    @Post("reservations/:id/charges")
    @UseRequestGuards(requireBillingWrite)
    postCharge(@Req() req: Request) {
        return runBillingAction(
            req,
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
    }

    @Post("reservations/:id/charges/:chargeId/void")
    @HttpCode(200)
    @UseRequestGuards(requireBillingVoid)
    voidCharge(@Req() req: Request) {
        return runBillingAction(
            req,
            ({ organizationId, userId, req }) => {
                const { id, chargeId } = chargeParamSchema.parse(req.params);
                return voidCharge(
                    organizationId,
                    id,
                    chargeId,
                    userId,
                    voidSchema.parse(req.body).reason,
                );
            },
            (f, req) => {
                const c = f.charges.find(
                    (x) => x.id === chargeParamSchema.parse(req.params).chargeId,
                )!;
                return {
                    action: "billing.charge_voided",
                    category: "billing",
                    entityId: f.reservation.id,
                    summary: `Voided ${c.description} (${money(c.amount)}) for ${who(f)}: ${c.voided?.reason ?? ""}`,
                    metadata: { amount: c.amount },
                };
            },
        );
    }

    @Post("reservations/:id/payments")
    @UseRequestGuards(requireBillingWrite)
    recordPayment(@Req() req: Request) {
        return runBillingAction(
            req,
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
    }

    @Post("reservations/:id/payments/:paymentId/void")
    @HttpCode(200)
    @UseRequestGuards(requireBillingVoid)
    voidPayment(@Req() req: Request) {
        return runBillingAction(
            req,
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
                const p = f.payments.find(
                    (x) => x.id === paymentParamSchema.parse(req.params).paymentId,
                )!;
                return {
                    action: "billing.payment_voided",
                    category: "billing",
                    entityId: f.reservation.id,
                    summary: `Voided a ${money(p.amount)} ${p.type.toLowerCase()} for ${who(f)}: ${p.voided?.reason ?? ""}`,
                    metadata: { amount: p.amount },
                };
            },
        );
    }

    @Post("reservations/:id/invoice")
    @UseRequestGuards(requireBillingWrite)
    issueInvoice(@Req() req: Request) {
        return runBillingAction(
            req,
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
    }

    @Post("reservations/:id/discounts")
    @UseRequestGuards(requireBillingDiscount)
    applyDiscount(@Req() req: Request) {
        return runBillingAction(
            req,
            ({ organizationId, userId, req }) =>
                applyDiscount(
                    organizationId,
                    reservationIdParamSchema.parse(req.params).id,
                    userId,
                    discountSchema.parse(req.body),
                    hasPermission(
                        (req as TenantScopedRequest).tenant.access,
                        "billing.discount_override",
                    ),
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
    }

    @Post("invoices/:id/void")
    @HttpCode(200)
    @UseRequestGuards(requireBillingVoid)
    voidInvoice(@Req() req: Request) {
        return runBillingAction(
            req,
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
    }

    @Post("invoices/:id/email")
    @HttpCode(200)
    @UseRequestGuards(requireBillingWrite)
    emailInvoice(@Req() req: Request) {
        return runBillingAction(
            req,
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
    }

    @Get("payments/:id/receipt")
    getReceipt(@Req() req: Request) {
        return runBillingAction(req, ({ organizationId, req }) =>
            getReceipt(organizationId, paymentIdParamSchema.parse(req.params).id),
        );
    }

    @Get("folios")
    async listOpenFolios(@Req() req: Request) {
        return runBillingAction(req, async ({ organizationId }) => {
            const { rows: folios, pagination } = await listOpenFoliosPage(organizationId, optionalListPage(req.query));
            return { folios, pagination };
        });
    }

    @Get("invoices")
    async listInvoices(@Req() req: Request) {
        return runBillingAction(req, async ({ organizationId }) => {
            const { rows: invoices, pagination } = await listInvoicesPage(organizationId, optionalListPage(req.query));
            return { invoices, pagination };
        });
    }

    @Get("invoices/:id")
    getInvoice(@Req() req: Request) {
        return runBillingAction(req, ({ organizationId, req }) =>
            getInvoice(organizationId, invoiceIdParamSchema.parse(req.params).id),
        );
    }
}
