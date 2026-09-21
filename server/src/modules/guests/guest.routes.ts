import { Router } from "express";
import { requireSession } from "../../middlewares/require-session.js";
import { requireTenantContext } from "../../middlewares/require-tenant-context.js";
import { listGuestsHandler, getGuestHandler } from "./guest.controller.js";

export const guestRoutes: Router = Router();

// Read-only module: no mutation routes exist yet, so no mutation-access
// guard is needed — every tenant role (including PLATFORM_VIEW) can read,
// matching the same GET-has-no-extra-guard convention as Rooms/Reservations.
guestRoutes.use(requireSession, requireTenantContext);

guestRoutes.get("/", listGuestsHandler);
guestRoutes.get("/:id", getGuestHandler);
