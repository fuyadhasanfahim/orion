import { Router } from "express";
import { requireSession } from "../../middlewares/require-session.js";
import { requireTenantContext } from "../../middlewares/require-tenant-context.js";
import { listHousekeepingRoomsHandler } from "./housekeeping.controller.js";

export const housekeepingRoutes: Router = Router();

housekeepingRoutes.use(requireSession, requireTenantContext);

// Read-only module: status mutation reuses the existing
// PATCH /api/rooms/:id/status endpoint (room.routes.ts) rather than a
// second mutation path, so the transition matrix stays defined in one place.
housekeepingRoutes.get("/rooms", listHousekeepingRoomsHandler);
