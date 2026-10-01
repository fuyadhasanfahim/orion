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

function handle(run: (organizationId: string, req: Request) => Promise<unknown>) {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            res.status(200).json(
                await run((req as TenantScopedRequest).tenant.organizationId, req),
            );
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
    handle((org, req) =>
        updateRolePermissions(
            org,
            roleParamSchema.parse(req.params).role,
            updateRolePermissionsSchema.parse(req.body).permissions,
        ),
    ),
);
permissionsRoutes.post(
    "/roles/:role/reset",
    handle((org, req) => resetRolePermissions(org, roleParamSchema.parse(req.params).role)),
);
permissionsRoutes.get(
    "/members/:userId",
    handle((org, req) => getMemberPermissions(org, memberParamSchema.parse(req.params).userId)),
);
permissionsRoutes.put(
    "/members/:userId",
    handle((org, req) =>
        updateMemberPermissions(
            org,
            memberParamSchema.parse(req.params).userId,
            updateMemberPermissionsSchema.parse(req.body).overrides,
        ),
    ),
);
