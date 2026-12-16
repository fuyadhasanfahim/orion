import { optionalListPage } from "../../core/pagination.js";
import { Controller, Get, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { UseRequestGuards } from "../../core/request-guards.js";
import { ScopedController } from "../../core/scoped.controller.js";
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
import { closeShift, getCurrentShift, listShiftClosesPage } from "./shift.service.js";
const closeShiftSchema = z.object({
    countedCash: moneySchema,
    note: z.string().trim().max(1000).optional(),
});

const taka = (amount: string) =>
    `৳${Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;

@Controller("api/shifts")
@UseRequestGuards(requireSession, requireTenantContext, requireBillingRead)
export class ShiftController extends ScopedController {
    @Get("current")
    getCurrentShift(@Req() req: Request) {
        const { organizationId: org } = (req as TenantScopedRequest).tenant;
        return getCurrentShift(org);
    }

    @Get()
    async listShiftCloses(@Req() req: Request) {
        const { organizationId: org } = (req as TenantScopedRequest).tenant;
        const { rows: closes, pagination } = await listShiftClosesPage(org, undefined, optionalListPage(req.query));
        return { closes, pagination };
    }

    @Post("close")
    @UseRequestGuards(requireBillingWrite)
    async closeShift(@Req() req: Request) {
        const { organizationId: org } = (req as TenantScopedRequest).tenant;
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
    }
}
