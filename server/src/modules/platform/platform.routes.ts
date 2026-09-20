import { Router } from "express";
import { requireSession } from "../../middlewares/require-session.js";
import { requireSuperAdmin } from "../../middlewares/require-super-admin.js";
import {
    sendOwnerInvitationHandler,
    listOwnerInvitationsHandler,
    createOrganizationHandler,
    listOrganizationsHandler,
    getOrganizationHandler,
    viewOrganizationHandler,
    exitOrganizationViewHandler,
} from "./platform.controller.js";

export const platformRoutes: Router = Router();

platformRoutes.post("/invitations", requireSession, requireSuperAdmin, sendOwnerInvitationHandler);
platformRoutes.get("/invitations", requireSession, requireSuperAdmin, listOwnerInvitationsHandler);

// Any authenticated user may call this — authorization comes from owning a
// valid, PENDING PLATFORM_OWNER invitation for their own email, verified
// inside the service, not from a role check here.
platformRoutes.post("/organizations", requireSession, createOrganizationHandler);

platformRoutes.get("/organizations", requireSession, requireSuperAdmin, listOrganizationsHandler);
platformRoutes.get(
    "/organizations/:organizationId",
    requireSession,
    requireSuperAdmin,
    getOrganizationHandler,
);
platformRoutes.post(
    "/organizations/:organizationId/view",
    requireSession,
    requireSuperAdmin,
    viewOrganizationHandler,
);
platformRoutes.post("/view/exit", requireSession, requireSuperAdmin, exitOrganizationViewHandler);
