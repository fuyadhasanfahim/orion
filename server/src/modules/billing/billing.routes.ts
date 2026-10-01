import { Router } from "express";
import { requireSession } from "../../middlewares/require-session.js";
import {
    requireBillingRead,
    requireBillingVoid,
    requireBillingWrite,
    requireTenantContext,
} from "../../middlewares/require-tenant-context.js";
import {
    getFolioHandler,
    getInvoiceHandler,
    issueInvoiceHandler,
    listInvoicesHandler,
    listOpenFoliosHandler,
    postChargeHandler,
    recordPaymentHandler,
    voidChargeHandler,
    voidPaymentHandler,
} from "./billing.controller.js";

const canBill = requireBillingWrite;
const canVoid = requireBillingVoid;

export const billingRoutes: Router = Router();

billingRoutes.use(requireSession, requireTenantContext, requireBillingRead);

billingRoutes.get("/reservations/:id/folio", getFolioHandler);
billingRoutes.post("/reservations/:id/charges", canBill, postChargeHandler);
billingRoutes.post("/reservations/:id/charges/:chargeId/void", canVoid, voidChargeHandler);
billingRoutes.post("/reservations/:id/payments", canBill, recordPaymentHandler);
billingRoutes.post("/reservations/:id/payments/:paymentId/void", canVoid, voidPaymentHandler);
billingRoutes.post("/reservations/:id/invoice", canBill, issueInvoiceHandler);
billingRoutes.get("/folios", listOpenFoliosHandler);
billingRoutes.get("/invoices", listInvoicesHandler);
billingRoutes.get("/invoices/:id", getInvoiceHandler);
