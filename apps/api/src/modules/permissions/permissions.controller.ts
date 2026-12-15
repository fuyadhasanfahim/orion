import { Controller, Get, Post, Put, Req, HttpCode } from "@nestjs/common";
import type { Request } from "express";
import { UseRequestGuards } from "../../core/request-guards.js";
import { ScopedController } from "../../core/scoped.controller.js";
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

// Mutations pass a summary so the change lands in the activity log.
async function runPermissionAction<T>(
    req: Request,
    run: (organizationId: string, req: Request) => Promise<T>,
    summary?: (result: T) => string,
): Promise<T> {
    const result = await run((req as TenantScopedRequest).tenant.organizationId, req);
    if (summary) {
        await logActivity(req, {
            action: "settings.permissions_changed",
            category: "settings",
            summary: summary(result),
        });
    }
    return result;
}

@Controller("api/permissions")
@UseRequestGuards(requireSession, requireTenantContext, requireOwner)
export class PermissionsController extends ScopedController {
    @Get()
    getPermissionsOverview(@Req() req: Request) {
        return runPermissionAction(req, (org) => getPermissionsOverview(org));
    }

    @Put("roles/:role")
    updateRolePermissions(@Req() req: Request) {
        return runPermissionAction(
            req,
            (org, req) =>
                updateRolePermissions(
                    org,
                    roleParamSchema.parse(req.params).role,
                    updateRolePermissionsSchema.parse(req.body).permissions,
                ),
            (r) => `Changed ${roleName(r.role)} permissions`,
        );
    }

    @Post("roles/:role/reset")
    @HttpCode(200)
    resetRolePermissions(@Req() req: Request) {
        return runPermissionAction(
            req,
            (org, req) => resetRolePermissions(org, roleParamSchema.parse(req.params).role),
            (r) => `Reset ${roleName(r.role)} permissions to defaults`,
        );
    }

    @Get("members/:userId")
    getMemberPermissions(@Req() req: Request) {
        return runPermissionAction(req, (org, req) =>
            getMemberPermissions(org, memberParamSchema.parse(req.params).userId),
        );
    }

    @Put("members/:userId")
    updateMemberPermissions(@Req() req: Request) {
        return runPermissionAction(
            req,
            (org, req) =>
                updateMemberPermissions(
                    org,
                    memberParamSchema.parse(req.params).userId,
                    updateMemberPermissionsSchema.parse(req.body).overrides,
                ),
            (m) => `Updated permission exceptions for ${m.member.name}`,
        );
    }
}
