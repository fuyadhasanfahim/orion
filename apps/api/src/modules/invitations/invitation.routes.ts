import { Router } from "express";
import { requireSession } from "../../middlewares/require-session.js";
import { publicRateLimit } from "../../middlewares/rate-limit.js";
import {
    sendInvitationHandler,
    validateInvitationHandler,
    acceptInvitationHandler,
    setupTenantInvitationHandler,
} from "./invitation.controller.js";

export const invitationRoutes: Router = Router();

invitationRoutes.post("/", requireSession, sendInvitationHandler);
invitationRoutes.get("/:token", publicRateLimit, validateInvitationHandler);
invitationRoutes.post("/:token/accept", requireSession, acceptInvitationHandler);
// Deliberately public (no requireSession) — this is what creates the
// session for a brand-new invited staff member. See
// setupTenantInvitationHandler.
invitationRoutes.post("/:token/setup", publicRateLimit, setupTenantInvitationHandler);
