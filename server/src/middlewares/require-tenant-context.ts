import type { NextFunction, Request, Response } from "express";
import { AppError } from "../core/errors.js";
import { getTenantContext } from "../modules/tenant/tenant.service.js";
import { readPlatformViewOrganizationId } from "../lib/platform-view-cookie.js";
import type { AuthedRequest } from "./require-session.js";
import type { TenantContext } from "../modules/tenant/tenant.types.js";

export interface TenantScopedRequest extends AuthedRequest {
    tenant: { organizationId: string; access: TenantContext["access"] };
}

// Must run after requireSession. Resolves the same server-authoritative
// organization context as GET /api/tenant/context (tenant.service.ts) —
// every tenant-scoped module (rooms, room-types, ...) gates through this
// instead of trusting a client-supplied organizationId. For a Super Admin
// this only ever comes from the signed platform-view cookie, never from an
// OrganizationMembership.
export async function requireTenantContext(
    req: Request,
    _res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { userId, userName, userEmail, platformRole } = (req as AuthedRequest).session;
        const viewOrganizationId =
            platformRole === "SUPER_ADMIN" ? readPlatformViewOrganizationId(req, userId) : null;
        const context = await getTenantContext({
            userId,
            userName,
            userEmail,
            platformRole,
            viewOrganizationId,
        });
        (req as TenantScopedRequest).tenant = {
            organizationId: context.organization.id,
            access: context.access,
        };
        next();
    } catch (err) {
        next(err);
    }
}

// The smallest reusable mutation policy for inventory data (Room/RoomType):
// PLATFORM_VIEW is read-only, and only OWNER/ADMIN/MANAGER may mutate.
// RECEPTIONIST/HOUSEKEEPER/ACCOUNTANT/MAINTENANCE don't get inventory writes
// until a real permission system replaces this. Must run after
// requireTenantContext.
const INVENTORY_MUTATION_ROLES = new Set(["OWNER", "ADMIN", "MANAGER"]);

export function requireTenantMutationAccess(
    req: Request,
    _res: Response,
    next: NextFunction,
): void {
    const { access } = (req as TenantScopedRequest).tenant;
    if (access.mode === "PLATFORM_VIEW") {
        next(new AppError(403, "Platform view is read-only"));
        return;
    }
    if (!INVENTORY_MUTATION_ROLES.has(access.role)) {
        next(new AppError(403, "Your role does not allow managing room inventory"));
        return;
    }
    next();
}

// Reservations are hotel front-desk operations: OWNER/ADMIN/MANAGER plus
// RECEPTIONIST (who doesn't get inventory writes) may create/update/cancel
// them. HOUSEKEEPER/ACCOUNTANT/MAINTENANCE stay read-only until they get
// specific reservation permissions. Must run after requireTenantContext.
const RESERVATION_MUTATION_ROLES = new Set(["OWNER", "ADMIN", "MANAGER", "RECEPTIONIST"]);

export function requireReservationMutationAccess(
    req: Request,
    _res: Response,
    next: NextFunction,
): void {
    const { access } = (req as TenantScopedRequest).tenant;
    if (access.mode === "PLATFORM_VIEW") {
        next(new AppError(403, "Platform view is read-only"));
        return;
    }
    if (!RESERVATION_MUTATION_ROLES.has(access.role)) {
        next(new AppError(403, "Your role does not allow managing reservations"));
        return;
    }
    next();
}

// Inviting staff is narrower than every other tenant mutation gate: only
// OWNER/ADMIN, not MANAGER. Must run after requireTenantContext.
const STAFF_INVITATION_ROLES = new Set(["OWNER", "ADMIN"]);

export function requireStaffInvitationAccess(
    req: Request,
    _res: Response,
    next: NextFunction,
): void {
    const { access } = (req as TenantScopedRequest).tenant;
    if (access.mode === "PLATFORM_VIEW") {
        next(new AppError(403, "Platform view is read-only"));
        return;
    }
    if (!STAFF_INVITATION_ROLES.has(access.role)) {
        next(new AppError(403, "Your role does not allow inviting staff"));
        return;
    }
    next();
}

// Generic form of the gates above for newer modules: PLATFORM_VIEW is always
// read-only, and only `roles` pass. Must run after requireTenantContext.
export function requireTenantRole(roles: readonly string[], deniedMessage: string) {
    const allowed = new Set(roles);
    return (req: Request, _res: Response, next: NextFunction): void => {
        const { access } = (req as TenantScopedRequest).tenant;
        if (access.mode === "PLATFORM_VIEW") {
            next(new AppError(403, "Platform view is read-only"));
            return;
        }
        if (!allowed.has(access.role)) {
            next(new AppError(403, deniedMessage));
            return;
        }
        next();
    };
}

// Money is readable by the front desk and finance, not by housekeeping or
// maintenance. PLATFORM_VIEW (Super Admin) may read, never write.
export const BILLING_ROLES = ["OWNER", "ADMIN", "MANAGER", "RECEPTIONIST", "ACCOUNTANT"] as const;
// Voiding reverses money already on the books — supervisors and finance only.
export const BILLING_VOID_ROLES = ["OWNER", "ADMIN", "MANAGER", "ACCOUNTANT"] as const;
export const SETTINGS_ROLES = ["OWNER", "ADMIN"] as const;

export function requireBillingRead(req: Request, _res: Response, next: NextFunction): void {
    const { access } = (req as TenantScopedRequest).tenant;
    if (
        access.mode === "PLATFORM_VIEW" ||
        (BILLING_ROLES as readonly string[]).includes(access.role)
    ) {
        next();
        return;
    }
    next(new AppError(403, "Your role does not allow viewing billing"));
}
