import type { Request } from "express";
import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "./prisma.js";
import { logger } from "../core/logger.js";
import { emailMany, escapeHtml, hotelOwners, orionEmail } from "./notify.js";
import type { TenantScopedRequest } from "../middlewares/require-tenant-context.js";

export type ActivityCategory = "reservation" | "room" | "billing" | "team" | "settings";

export interface ActivityEntry {
    action: string;
    category: ActivityCategory;
    entityId?: string;
    summary: string;
    metadata?: Prisma.InputJsonValue;
}

/**
 * Records a completed action for the Reports activity log. Called after the
 * mutation succeeded; a logging failure is reported but never fails the
 * user's request (the change itself already happened).
 */
export async function logActivity(req: Request, entry: ActivityEntry): Promise<void> {
    const { tenant, session } = req as TenantScopedRequest;
    try {
        await prisma.activityLog.create({
            data: {
                organizationId: tenant.organizationId,
                actorId: session.userId,
                actorName: session.userName,
                ...entry,
            },
        });
    } catch (err) {
        logger.warn({ err, action: entry.action }, "Failed to write activity log");
    }
    if (needsOwnerAlert(entry)) await alertOwners(req, entry);
}

// Money leaving the books, or the books not adding up — the owner hears
// about it by email as it happens (it also shows in the bell and the log).
function needsOwnerAlert(entry: ActivityEntry): boolean {
    const meta = (entry.metadata ?? {}) as Record<string, unknown>;
    switch (entry.action) {
        case "billing.discount_applied":
            return meta.overLimit === true;
        case "billing.shift_closed":
            return meta.flagged === true;
        case "billing.payment_voided":
        case "billing.invoice_voided":
            return true;
        default:
            return false;
    }
}

async function alertOwners(req: Request, entry: ActivityEntry): Promise<void> {
    const { tenant, session } = req as TenantScopedRequest;
    try {
        const [owners, org] = await Promise.all([
            hotelOwners(tenant.organizationId),
            prisma.organization.findUnique({ where: { id: tenant.organizationId }, select: { name: true } }),
        ]);
        // The owner who did it doesn't need telling.
        const to = owners.filter((o) => o.email !== session.userEmail).map((o) => o.email);
        if (to.length === 0) return;
        emailMany(
            to,
            `${org?.name ?? "Your hotel"}: ${entry.summary.slice(0, 80)}`,
            orionEmail(
                "Something at your hotel needs a look",
                `<p><b>${escapeHtml(session.userName)}</b> — ${escapeHtml(entry.summary)}</p>
<p style="color:#6b7280">${new Date().toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })}</p>`,
                { label: "Open the activity log", path: "/reports" },
            ),
        );
    } catch (err) {
        logger.warn({ err, action: entry.action }, "Failed to alert hotel owners");
    }
}
