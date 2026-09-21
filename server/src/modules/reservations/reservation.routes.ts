import { Router } from "express";
import { requireSession } from "../../middlewares/require-session.js";
import {
    requireTenantContext,
    requireReservationMutationAccess,
} from "../../middlewares/require-tenant-context.js";
import {
    listReservationsHandler,
    getReservationHandler,
    createReservationHandler,
    updateReservationHandler,
    cancelReservationHandler,
    lookupGuestByPhoneHandler,
} from "./reservation.controller.js";

export const reservationRoutes: Router = Router();

reservationRoutes.use(requireSession, requireTenantContext);

reservationRoutes.get("/", listReservationsHandler);
// Two path segments, so this never collides with the single-segment `/:id`
// below — must still be registered first for clarity.
reservationRoutes.get("/guests/lookup", lookupGuestByPhoneHandler);
reservationRoutes.get("/:id", getReservationHandler);
reservationRoutes.post("/", requireReservationMutationAccess, createReservationHandler);
reservationRoutes.patch("/:id", requireReservationMutationAccess, updateReservationHandler);
reservationRoutes.post("/:id/cancel", requireReservationMutationAccess, cancelReservationHandler);
