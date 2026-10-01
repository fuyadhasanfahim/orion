import { Router } from "express";
import { requireSession } from "../../middlewares/require-session.js";
import {
    requireReservationMutationAccess,
    requireTenantContext,
} from "../../middlewares/require-tenant-context.js";
import {
    listGuestsHandler,
    getGuestHandler,
    updateGuestHandler,
    guestDuplicatesHandler,
    mergeGuestHandler,
} from "./guest.controller.js";

export const guestRoutes: Router = Router();

// Every tenant role (including PLATFORM_VIEW) can read guests. Editing a
// profile and merging duplicates are front-desk work, gated like
// reservations (reservations.manage).
guestRoutes.use(requireSession, requireTenantContext);

guestRoutes.get("/", listGuestsHandler);
guestRoutes.get("/:id", getGuestHandler);
guestRoutes.get("/:id/duplicates", guestDuplicatesHandler);
guestRoutes.patch("/:id", requireReservationMutationAccess, updateGuestHandler);
guestRoutes.post("/:id/merge", requireReservationMutationAccess, mergeGuestHandler);
