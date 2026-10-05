import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { requireSession } from "../../middlewares/require-session.js";
import {
    requireBillingRead,
    requireBillingWrite,
    requireTenantContext,
    type TenantScopedRequest,
} from "../../middlewares/require-tenant-context.js";
import { logActivity } from "../../lib/activity.js";
import { moneySchema } from "../billing/billing.schema.js";
import { closeShift, getCurrentShift, listShiftCloses } from "./shift.service.js";

const closeShiftSchema = z.object({
    countedCash: moneySchema,
    note: z.string().trim().max(1000).optional(),
});

function handle(status: number, run: (org: string, req: Request) => Promise<unknown>) {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            res.status(status).json(
                await run((req as TenantScopedRequest).tenant.organizationId, req),
            );
        } catch (err) {
            next(err);
        }
    };
}

const taka = (amount: string) =>
    `৳${Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;

export const shiftRoutes: Router = Router();

shiftRoutes.use(requireSession, requireTenantContext, requireBillingRead);

shiftRoutes.get(
    "/current",
    handle(200, (org) => getCurrentShift(org)),
);
shiftRoutes.get(
    "/",
    handle(200, async (org) => ({ closes: await listShiftCloses(org) })),
);
shiftRoutes.post(
    "/close",
    requireBillingWrite,
    handle(201, async (org, req) => {
        const { userId } = (req as TenantScopedRequest).session;
        const close = await closeShift(org, userId, closeShiftSchema.parse(req.body));
        const diff = Number(close.difference);
        await logActivity(req, {
            action: "billing.shift_closed",
            category: "billing",
            entityId: close.id,
            summary: `Closed the shift: cash counted ${taka(close.countedCash)} vs expected ${taka(close.expectedCash)}${diff === 0 ? " (balanced)" : diff < 0 ? ` (short ${taka(String(-diff))})` : ` (over ${taka(close.difference)})`}`,
            metadata: { difference: close.difference, flagged: close.flagged },
        });
        return close;
    }),
);
