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
    confirmReservationHandler,
    checkInReservationHandler,
    checkOutReservationHandler,
    noShowReservationHandler,
    lookupGuestByPhoneHandler,
    moveRoomHandler,
    calendarHandler,
    createGroupHandler,
    groupActionHandler,
    sendConfirmationHandler,
} from "./reservation.controller.js";

export const reservationRoutes: Router = Router();

reservationRoutes.use(requireSession, requireTenantContext);

reservationRoutes.get("/", listReservationsHandler);
// Two path segments, so this never collides with the single-segment `/:id`
// below — must still be registered first for clarity.
reservationRoutes.get("/guests/lookup", lookupGuestByPhoneHandler);
reservationRoutes.get("/calendar", calendarHandler);
reservationRoutes.get("/:id", getReservationHandler);
reservationRoutes.post("/", requireReservationMutationAccess, createReservationHandler);
reservationRoutes.post("/groups", requireReservationMutationAccess, createGroupHandler);
reservationRoutes.post(
    "/groups/:groupId/:action",
    requireReservationMutationAccess,
    groupActionHandler,
);
reservationRoutes.patch("/:id", requireReservationMutationAccess, updateReservationHandler);
reservationRoutes.post("/:id/cancel", requireReservationMutationAccess, cancelReservationHandler);
reservationRoutes.post("/:id/confirm", requireReservationMutationAccess, confirmReservationHandler);
reservationRoutes.post(
    "/:id/check-in",
    requireReservationMutationAccess,
    checkInReservationHandler,
);
reservationRoutes.post(
    "/:id/check-out",
    requireReservationMutationAccess,
    checkOutReservationHandler,
);
reservationRoutes.post("/:id/no-show", requireReservationMutationAccess, noShowReservationHandler);
reservationRoutes.post("/:id/move-room", requireReservationMutationAccess, moveRoomHandler);
reservationRoutes.post(
    "/:id/send-confirmation",
    requireReservationMutationAccess,
    sendConfirmationHandler,
);
