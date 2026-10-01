import type { Request } from "express";
import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "./prisma.js";
import { logger } from "../core/logger.js";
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
}
