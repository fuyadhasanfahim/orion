import { Router } from "express";
import { requireSession } from "../../middlewares/require-session.js";
import {
    sendInvitationHandler,
    validateInvitationHandler,
    acceptInvitationHandler,
} from "./invitation.controller.js";

export const invitationRoutes: Router = Router();

invitationRoutes.post("/", requireSession, sendInvitationHandler);
invitationRoutes.get("/:token", validateInvitationHandler);
invitationRoutes.post("/:token/accept", requireSession, acceptInvitationHandler);
