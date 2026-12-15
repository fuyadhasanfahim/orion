import { requireStaffCapacity } from "../../middlewares/require-plan.js";
import { Router } from "express";
import { requireSession } from "../../middlewares/require-session.js";
import {
    requireTenantContext,
    requireStaffInvitationAccess,
    requireStaffManage,
} from "../../middlewares/require-tenant-context.js";
import {
    listStaffHandler,
    getStaffHandler,
    inviteStaffHandler,
    listStaffInvitationsHandler,
    resendStaffInvitationHandler,
    revokeStaffInvitationHandler,
    deleteStaffInvitationHandler,
    updateStaffRoleHandler,
    removeStaffHandler,
} from "./staff.controller.js";

export const staffRoutes: Router = Router();

staffRoutes.use(requireSession, requireTenantContext);

// The Directory itself, and the invitation list, stay read-only for every
// tenant role (including PLATFORM_VIEW), matching the same
// GET-has-no-extra-guard convention as Guests. Sending/resending/revoking/
// deleting an invitation are all OWNER/ADMIN-gated tenant management
// actions. "/invitations*" routes are registered before "/:id" so none of
// them get swallowed by the id param route.
staffRoutes.get("/invitations", listStaffInvitationsHandler);
staffRoutes.post("/invitations", requireStaffInvitationAccess, requireStaffCapacity, inviteStaffHandler);
staffRoutes.post(
    "/invitations/:id/resend",
    requireStaffInvitationAccess,
    resendStaffInvitationHandler,
);
staffRoutes.post(
    "/invitations/:id/revoke",
    requireStaffInvitationAccess,
    revokeStaffInvitationHandler,
);
staffRoutes.delete("/invitations/:id", requireStaffInvitationAccess, deleteStaffInvitationHandler);
staffRoutes.get("/", listStaffHandler);
staffRoutes.get("/:id", getStaffHandler);
staffRoutes.patch("/:id/role", requireStaffManage, updateStaffRoleHandler);
staffRoutes.delete("/:id", requireStaffManage, removeStaffHandler);
