import type { NextFunction, Request, Response } from "express";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../core/errors.js";
import { FEATURE_LABEL, PLAN_LIMITS, exceedsLimit, planHasFeature, type PlanFeature } from "../lib/plans.js";
import type { TenantScopedRequest } from "./require-tenant-context.js";

// Plan limits on *adding* things. Nothing is ever removed or hidden when a
// hotel moves to a smaller plan — it just can't add more until it upgrades.
// Must run after requireTenantContext.

function planOf(req: Request) {
    return (req as TenantScopedRequest).tenant.subscription?.plan ?? "TRIAL";
}

function limitError(message: string): AppError {
    return new AppError(403, `${message} Upgrade from the Subscription page to add more.`, true, "PLAN_LIMIT_REACHED");
}

export function requirePlanFeature(feature: PlanFeature) {
    return (req: Request, _res: Response, next: NextFunction): void => {
        const plan = planOf(req);
        if (planHasFeature(plan, feature)) return next();
        next(
            new AppError(
                403,
                `${FEATURE_LABEL[feature]} aren't included in the ${PLAN_LIMITS[plan].label} plan. Upgrade from the Subscription page to use them.`,
                true,
                "PLAN_FEATURE_UNAVAILABLE",
            ),
        );
    };
}

export async function requireRoomCapacity(req: Request, _res: Response, next: NextFunction): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const plan = planOf(req);
        const rooms = await prisma.room.count({ where: { organizationId } });
        const limit = exceedsLimit(PLAN_LIMITS[plan].maxRooms, rooms);
        if (limit !== null) throw limitError(`The ${PLAN_LIMITS[plan].label} plan includes up to ${limit} rooms.`);
        next();
    } catch (err) {
        next(err);
    }
}

/** Staff besides the owner, counting invitations that are still open. */
export async function requireStaffCapacity(req: Request, _res: Response, next: NextFunction): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const plan = planOf(req);
        const [members, invites] = await Promise.all([
            prisma.organizationMembership.count({ where: { organizationId, role: { not: "OWNER" } } }),
            prisma.invitation.count({
                where: { organizationId, type: "TENANT_MEMBER", status: "PENDING", expiresAt: { gt: new Date() } },
            }),
        ]);
        const limit = exceedsLimit(PLAN_LIMITS[plan].maxStaff, members + invites);
        if (limit !== null) {
            throw limitError(`The ${PLAN_LIMITS[plan].label} plan includes up to ${limit} staff (open invitations count too).`);
        }
        next();
    } catch (err) {
        next(err);
    }
}
