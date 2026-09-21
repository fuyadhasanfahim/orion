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
} from "./reservation.controller.js";

export const reservationRoutes: Router = Router();

reservationRoutes.use(requireSession, requireTenantContext);

reservationRoutes.get("/", listReservationsHandler);
reservationRoutes.get("/:id", getReservationHandler);
reservationRoutes.post("/", requireReservationMutationAccess, createReservationHandler);
reservationRoutes.patch("/:id", requireReservationMutationAccess, updateReservationHandler);
reservationRoutes.post("/:id/cancel", requireReservationMutationAccess, cancelReservationHandler);
