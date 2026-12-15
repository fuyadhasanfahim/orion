import { Router, type NextFunction, type Request, type Response } from "express";
import { requireSession } from "../../middlewares/require-session.js";
import {
    requireOwner,
    requireTenantContext,
    type TenantScopedRequest,
} from "../../middlewares/require-tenant-context.js";
import {
    memberParamSchema,
    roleParamSchema,
    updateMemberPermissionsSchema,
    updateRolePermissionsSchema,
} from "./permissions.schema.js";
import {
    getMemberPermissions,
    getPermissionsOverview,
    resetRolePermissions,
    updateMemberPermissions,
    updateRolePermissions,
} from "./permissions.service.js";
import { logActivity } from "../../lib/activity.js";

const roleName = (role: string) => role.charAt(0) + role.slice(1).toLowerCase();

// Mutations pass `summary` so the change lands in the activity log.
function handle<T>(
    run: (organizationId: string, req: Request) => Promise<T>,
    summary?: (result: T, req: Request) => string,
) {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            const result = await run((req as TenantScopedRequest).tenant.organizationId, req);
            if (summary) {
                await logActivity(req, {
                    action: "settings.permissions_changed",
                    category: "settings",
                    summary: summary(result, req),
                });
            }
            res.status(200).json(result);
        } catch (err) {
            next(err);
        }
    };
}

export const permissionsRoutes: Router = Router();

// Owner-only, reads included: the matrix reveals exactly who can do what.
permissionsRoutes.use(requireSession, requireTenantContext, requireOwner);

permissionsRoutes.get(
    "/",
    handle((org) => getPermissionsOverview(org)),
);
permissionsRoutes.put(
    "/roles/:role",
    handle(
        (org, req) =>
            updateRolePermissions(
                org,
                roleParamSchema.parse(req.params).role,
                updateRolePermissionsSchema.parse(req.body).permissions,
            ),
        (r) => `Changed ${roleName(r.role)} permissions`,
    ),
);
permissionsRoutes.post(
    "/roles/:role/reset",
    handle(
        (org, req) => resetRolePermissions(org, roleParamSchema.parse(req.params).role),
        (r) => `Reset ${roleName(r.role)} permissions to defaults`,
    ),
);
permissionsRoutes.get(
    "/members/:userId",
    handle((org, req) => getMemberPermissions(org, memberParamSchema.parse(req.params).userId)),
);
permissionsRoutes.put(
    "/members/:userId",
    handle(
        (org, req) =>
            updateMemberPermissions(
                org,
                memberParamSchema.parse(req.params).userId,
                updateMemberPermissionsSchema.parse(req.body).overrides,
            ),
        (m) => `Updated permission exceptions for ${m.member.name}`,
    ),
);
