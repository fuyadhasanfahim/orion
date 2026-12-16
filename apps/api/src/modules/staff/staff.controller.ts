import { Controller, Get, Post, Patch, Delete, Req, Res, HttpCode } from "@nestjs/common";
import type { Request, Response } from "express";
import { UseRequestGuards } from "../../core/request-guards.js";
import { ScopedController } from "../../core/scoped.controller.js";
import { requireStaffCapacity } from "../../middlewares/require-plan.js";
import { requireSession, type AuthedRequest } from "../../middlewares/require-session.js";
import {
    requireTenantContext,
    requireStaffInvitationAccess,
    requireStaffManage,
    type TenantScopedRequest,
} from "../../middlewares/require-tenant-context.js";
import {
    staffListQuerySchema,
    staffIdParamSchema,
    inviteStaffSchema,
    staffInvitableRoleSchema,
    staffInvitationListQuerySchema,
    invitationIdParamSchema,
    updateStaffRoleSchema,
} from "./staff.schema.js";
import {
    listStaff,
    getStaff,
    inviteStaffMember,
    listStaffInvitations,
    editStaffInvitation,
    getStaffInvitationLink,
    resendStaffInvitation,
    revokeStaffInvitation,
    deleteStaffInvitation,
    updateStaffRole,
    removeStaff,
} from "./staff.service.js";
import { logActivity } from "../../lib/activity.js";
const roleLabel = (role: string) => role.charAt(0) + role.slice(1).toLowerCase();

@Controller("api/staff")
@UseRequestGuards(requireSession, requireTenantContext)
export class StaffController extends ScopedController {
    // The Directory itself, and the invitation list, stay read-only for every
    // tenant role (including PLATFORM_VIEW), matching the same
    // GET-has-no-extra-guard convention as Guests. Sending/resending/revoking/
    // deleting an invitation are all OWNER/ADMIN-gated tenant management
    // actions. "/invitations*" routes are registered before "/:id" so none of
    // them get swallowed by the id param route.
    @Get("invitations")
    async listStaffInvitations(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const query = staffInvitationListQuerySchema.parse(req.query);
        const result = await listStaffInvitations(organizationId, query);
        return result;
    }

    @Post("invitations")
    @UseRequestGuards(requireStaffInvitationAccess, requireStaffCapacity)
    async inviteStaff(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { userId } = (req as AuthedRequest).session;
        const input = inviteStaffSchema.parse(req.body);
        await inviteStaffMember(organizationId, userId, input);
        await logActivity(req, {
            action: "team.invited",
            category: "team",
            summary: `Invited ${input.email} as ${input.role.toLowerCase()}`,
        });
        return { message: "Invitation sent" };
    }

    @Patch("invitations/:id")
    @UseRequestGuards(requireStaffInvitationAccess)
    async editStaffInvitation(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = invitationIdParamSchema.parse(req.params);
        const role = staffInvitableRoleSchema.parse(req.body?.role);
        const edited = await editStaffInvitation(organizationId, id, role);
        await logActivity(req, {
            action: "team.invitation_updated",
            category: "team",
            entityId: id,
            summary: `Changed the invitation for ${edited.email} to ${roleLabel(edited.role)}`,
        });
        return edited;
    }

    @Get("invitations/:id/link")
    @UseRequestGuards(requireStaffInvitationAccess)
    async staffInvitationLink(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = invitationIdParamSchema.parse(req.params);
        res.setHeader("Cache-Control", "no-store");
        return getStaffInvitationLink(organizationId, id);
    }

    @Post("invitations/:id/resend")
    @HttpCode(200)
    @UseRequestGuards(requireStaffInvitationAccess)
    async resendStaffInvitation(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = invitationIdParamSchema.parse(req.params);
        const resent = await resendStaffInvitation(organizationId, id);
        await logActivity(req, {
            action: "team.invitation_resent",
            category: "team",
            entityId: id,
            summary: `Resent the invitation to ${resent.email}`,
        });
        return { message: "Invitation resent" };
    }

    @Post("invitations/:id/revoke")
    @HttpCode(200)
    @UseRequestGuards(requireStaffInvitationAccess)
    async revokeStaffInvitation(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = invitationIdParamSchema.parse(req.params);
        const revoked = await revokeStaffInvitation(organizationId, id);
        await logActivity(req, {
            action: "team.invitation_revoked",
            category: "team",
            entityId: id,
            summary: `Revoked the invitation to ${revoked.email}`,
        });
        return { message: "Invitation revoked" };
    }

    @Delete("invitations/:id")
    @UseRequestGuards(requireStaffInvitationAccess)
    async deleteStaffInvitation(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = invitationIdParamSchema.parse(req.params);
        const deleted = await deleteStaffInvitation(organizationId, id);
        await logActivity(req, {
            action: "team.invitation_deleted",
            category: "team",
            entityId: id,
            summary: `Deleted the invitation to ${deleted.email}`,
        });
        return { message: "Invitation deleted" };
    }

    @Get()
    async listStaff(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const query = staffListQuerySchema.parse(req.query);
        const result = await listStaff(organizationId, query);
        return result;
    }

    @Get(":id")
    async getStaff(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = staffIdParamSchema.parse(req.params);
        const detail = await getStaff(organizationId, id);
        return detail;
    }

    @Patch(":id/role")
    @UseRequestGuards(requireStaffManage)
    async updateStaffRole(@Req() req: Request) {
        const { organizationId, access } = (req as TenantScopedRequest).tenant;
        const { userId } = (req as AuthedRequest).session;
        const { id } = staffIdParamSchema.parse(req.params);
        const { role } = updateStaffRoleSchema.parse(req.body);
        const { member, previousRole } = await updateStaffRole(
            organizationId,
            { userId, role: access.role },
            id,
            role,
        );
        if (previousRole !== member.role) {
            await logActivity(req, {
                action: "team.role_changed",
                category: "team",
                entityId: id,
                summary: `Changed ${member.name}'s role from ${roleLabel(previousRole)} to ${roleLabel(member.role)}`,
            });
        }
        return member;
    }

    @Delete(":id")
    @UseRequestGuards(requireStaffManage)
    async removeStaff(@Req() req: Request) {
        const { organizationId, access } = (req as TenantScopedRequest).tenant;
        const { userId } = (req as AuthedRequest).session;
        const { id } = staffIdParamSchema.parse(req.params);
        const removed = await removeStaff(organizationId, { userId, role: access.role }, id);
        await logActivity(req, {
            action: "team.removed",
            category: "team",
            entityId: id,
            summary: `Removed ${removed.name} (${roleLabel(removed.role)}) from the hotel`,
        });
        return { message: "Staff member removed" };
    }
}
