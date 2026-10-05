import type { NextFunction, Request, Response } from "express";
import { AppError } from "../core/errors.js";
import { getTenantContext } from "../modules/tenant/tenant.service.js";
import { readActiveHotelId, readPlatformViewOrganizationId } from "../lib/platform-view-cookie.js";
import type { AuthedRequest } from "./require-session.js";
import type { TenantContext } from "../modules/tenant/tenant.types.js";
import { allowsRequest, type SubscriptionState } from "../lib/subscription.js";
import {
    platformViewPermissions,
    resolvePermissions,
    type Permission,
} from "../lib/permissions.js";

// `permissions` is always set by requireTenantContext; it's optional here only
// so a hand-built request (unit-style checks) falls back to role defaults.
type ScopedAccess = TenantContext["access"] extends infer A
    ? A extends { permissions: unknown }
        ? Omit<A, "permissions"> & { permissions?: readonly string[] }
        : never
    : never;

export interface TenantScopedRequest extends AuthedRequest {
    tenant: { organizationId: string; access: ScopedAccess; subscription?: SubscriptionState };
}

// Must run after requireSession. Resolves the same server-authoritative
// organization context as GET /api/tenant/context (tenant.service.ts) —
// every tenant-scoped module (rooms, room-types, ...) gates through this
// instead of trusting a client-supplied organizationId. For a Super Admin
// this only ever comes from the signed platform-view cookie, never from an
// OrganizationMembership.
/** The session plus the signed org cookies, as getTenantContext wants them. */
export function tenantContextParams(req: Request) {
    const { userId, userName, userEmail, platformRole } = (req as AuthedRequest).session;
    const superAdmin = platformRole === "SUPER_ADMIN";
    return {
        userId,
        userName,
        userEmail,
        platformRole,
        viewOrganizationId: superAdmin ? readPlatformViewOrganizationId(req, userId) : null,
        activeOrganizationId: superAdmin ? null : readActiveHotelId(req, userId),
    };
}

// What a hotel with a lapsed subscription may still reach on a route:
// "enforce" follows the subscription (read-only after grace, nothing when
// cancelled); "allow-reads" also lets a cancelled hotel read (exports);
// "allow" is for the subscription routes themselves, so a hotel can always pay.
type LapsedPolicy = "enforce" | "allow-reads" | "allow";

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const LAPSED_ERROR = {
    read_only: {
        code: "SUBSCRIPTION_READ_ONLY",
        message:
            "Your Orion subscription has expired, so the hotel is read-only. Renew it from the Subscription page to keep working.",
    },
    locked: {
        code: "SUBSCRIPTION_LOCKED",
        message:
            "This hotel's Orion subscription is cancelled. Renew it from the Subscription page to get access back.",
    },
} as const;

function tenantContextGate(policy: LapsedPolicy) {
    return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
        try {
            const context = await getTenantContext(tenantContextParams(req));
            (req as TenantScopedRequest).tenant = {
                organizationId: context.organization.id,
                access: context.access,
                subscription: context.subscription,
            };
            // Super Admin platform view is never blocked (and is read-only anyway).
            const access = context.subscription.access;
            const allowed =
                context.access.mode !== "TENANT" ||
                policy === "allow" ||
                (policy === "allow-reads" && READ_METHODS.has(req.method)) ||
                allowsRequest(access, req.method);
            if (!allowed && access !== "full") {
                const { code, message } = LAPSED_ERROR[access];
                throw new AppError(402, message, true, code);
            }
            next();
        } catch (err) {
            next(err);
        }
    };
}

export const requireTenantContext = tenantContextGate("enforce");
export const requireTenantContextReadable = tenantContextGate("allow-reads");
export const requireTenantContextAllowLapsed = tenantContextGate("allow");

// ─── Permission gates ───────────────────────────────────────────────────────
// Every tenant mutation is gated by a permission key (lib/permissions.ts),
// resolved per hotel from role defaults + stored overrides by
// requireTenantContext. Must run after requireTenantContext.

// A request built without requireTenantContext (unit-style checks) carries
// no resolved permissions — fall back to the role's defaults.
function effectivePermissions(access: TenantScopedRequest["tenant"]["access"]): readonly string[] {
    if ("permissions" in access && Array.isArray(access.permissions)) return access.permissions;
    return access.mode === "PLATFORM_VIEW"
        ? platformViewPermissions()
        : resolvePermissions(access.role);
}

export function hasPermission(
    access: TenantScopedRequest["tenant"]["access"],
    permission: Permission,
): boolean {
    return effectivePermissions(access).includes(permission);
}

export function requirePermission(permission: Permission, deniedMessage?: string) {
    return (req: Request, _res: Response, next: NextFunction): void => {
        const { access } = (req as TenantScopedRequest).tenant;
        if (hasPermission(access, permission)) {
            next();
            return;
        }
        next(
            new AppError(
                403,
                access.mode === "PLATFORM_VIEW"
                    ? "Platform view is read-only"
                    : (deniedMessage ?? "You don't have permission to do this"),
            ),
        );
    };
}

// Changing who-can-do-what is reserved for the hotel OWNER and isn't itself
// a grantable permission — otherwise anyone granted it could grant
// themselves everything.
export function requireOwner(req: Request, _res: Response, next: NextFunction): void {
    const { access } = (req as TenantScopedRequest).tenant;
    if (access.mode === "TENANT" && access.role === "OWNER") {
        next();
        return;
    }
    next(new AppError(403, "Only the hotel owner can change permissions"));
}

// Named gates used across the route files.
export const requireTenantMutationAccess = requirePermission(
    "rooms.manage",
    "Your role does not allow managing room inventory",
);
export const requireRoomStatusAccess = requirePermission(
    "rooms.status",
    "Your role does not allow changing room status",
);
export const requireReservationMutationAccess = requirePermission(
    "reservations.manage",
    "Your role does not allow managing reservations",
);
export const requireStaffInvitationAccess = requirePermission(
    "staff.invite",
    "Your role does not allow inviting staff",
);
export const requireBillingRead = requirePermission(
    "billing.view",
    "Your role does not allow viewing billing",
);
export const requireBillingWrite = requirePermission(
    "billing.manage",
    "Your role does not allow billing",
);
export const requireBillingDiscount = requirePermission(
    "billing.discount",
    "Your role does not allow giving discounts",
);
export const requireBillingVoid = requirePermission(
    "billing.void",
    "Your role does not allow voiding billing entries",
);
export const requireStaffManage = requirePermission(
    "staff.manage",
    "Your role does not allow managing staff",
);
export const requireSettingsWrite = requirePermission(
    "settings.manage",
    "Your role does not allow changing hotel settings",
);
export const requireReportsRead = requirePermission(
    "reports.view",
    "Your role does not allow viewing reports",
);
export const requireTasksManage = requirePermission(
    "tasks.manage",
    "Your role does not allow managing tasks",
);
