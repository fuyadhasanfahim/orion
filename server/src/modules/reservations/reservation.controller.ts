import type { NextFunction, Request, Response } from "express";
import {
    createReservationSchema,
    updateReservationSchema,
    reservationIdParamSchema,
    guestLookupQuerySchema,
    checkOutSchema,
    moveRoomSchema,
    calendarQuerySchema,
    createGroupReservationSchema,
    groupActionParamSchema,
} from "./reservation.schema.js";
import {
    listReservations,
    getReservation,
    createReservation,
    updateReservation,
    cancelReservation,
    confirmReservation,
    checkInReservation,
    checkOutReservation,
    markReservationNoShow,
    findGuestByPhone,
    moveReservationRoom,
    getAvailabilityCalendar,
    createGroupReservation,
    transitionGroup,
} from "./reservation.service.js";
import type { TenantScopedRequest } from "../../middlewares/require-tenant-context.js";
import { logActivity } from "../../lib/activity.js";
import { sendBookingConfirmation, sentChannels } from "../notifications/guest-notify.js";
import { logger } from "../../core/logger.js";

export async function listReservationsHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const reservations = await listReservations(organizationId);
        res.status(200).json({ reservations });
    } catch (err) {
        next(err);
    }
}

export async function getReservationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = reservationIdParamSchema.parse(req.params);
        const reservation = await getReservation(organizationId, id);
        res.status(200).json(reservation);
    } catch (err) {
        next(err);
    }
}

export async function createReservationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const input = createReservationSchema.parse(req.body);
        const reservation = await createReservation(organizationId, input);
        await logActivity(req, {
            action: "reservation.created",
            category: "reservation",
            entityId: reservation.id,
            summary: `Booked ${reservation.guestName} into room ${reservation.roomNumber} (${reservation.checkInDate} → ${reservation.checkOutDate})`,
            metadata: { room: reservation.roomNumber },
        });
        res.status(201).json(reservation);
    } catch (err) {
        next(err);
    }
}

export async function updateReservationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = reservationIdParamSchema.parse(req.params);
        const input = updateReservationSchema.parse(req.body);
        const reservation = await updateReservation(organizationId, id, input);
        await logActivity(req, {
            action: "reservation.updated",
            category: "reservation",
            entityId: reservation.id,
            summary: `Updated ${reservation.guestName}'s reservation (room ${reservation.roomNumber})`,
            metadata: { room: reservation.roomNumber },
        });
        res.status(200).json(reservation);
    } catch (err) {
        next(err);
    }
}

export async function lookupGuestByPhoneHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { phone } = guestLookupQuerySchema.parse(req.query);
        const guest = await findGuestByPhone(organizationId, phone);
        res.status(200).json({ guest });
    } catch (err) {
        next(err);
    }
}

export async function cancelReservationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = reservationIdParamSchema.parse(req.params);
        const reservation = await cancelReservation(organizationId, id);
        await logActivity(req, {
            action: "reservation.cancelled",
            category: "reservation",
            entityId: reservation.id,
            summary: `Cancelled ${reservation.guestName}'s reservation (room ${reservation.roomNumber})`,
            metadata: { room: reservation.roomNumber },
        });
        res.status(200).json(reservation);
    } catch (err) {
        next(err);
    }
}

export async function confirmReservationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = reservationIdParamSchema.parse(req.params);
        const reservation = await confirmReservation(organizationId, id);
        await logActivity(req, {
            action: "reservation.confirmed",
            category: "reservation",
            entityId: reservation.id,
            summary: `Confirmed ${reservation.guestName}'s reservation (room ${reservation.roomNumber})`,
            metadata: { room: reservation.roomNumber },
        });
        res.status(200).json(reservation);
        // Tell the guest in the background — a slow mail server mustn't hold
        // up the front desk, and a failed message doesn't undo the booking.
        void sendBookingConfirmation(organizationId, reservation.id)
            .then((result) => {
                const via = sentChannels(result);
                if (!via) return;
                return logActivity(req, {
                    action: "reservation.confirmation_sent",
                    category: "reservation",
                    entityId: reservation.id,
                    summary: `Sent ${reservation.guestName} a booking confirmation by ${via}`,
                });
            })
            .catch((err: unknown) => logger.warn({ err }, "Booking confirmation failed"));
    } catch (err) {
        next(err);
    }
}

export async function checkInReservationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = reservationIdParamSchema.parse(req.params);
        const reservation = await checkInReservation(organizationId, id);
        await logActivity(req, {
            action: "reservation.checked_in",
            category: "reservation",
            entityId: reservation.id,
            summary: `Checked in ${reservation.guestName} to room ${reservation.roomNumber}`,
            metadata: { room: reservation.roomNumber },
        });
        res.status(200).json(reservation);
    } catch (err) {
        next(err);
    }
}

export async function checkOutReservationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = reservationIdParamSchema.parse(req.params);
        const { shortenStay } = checkOutSchema.parse(req.body ?? {});
        const reservation = await checkOutReservation(organizationId, id, { shortenStay });
        await logActivity(req, {
            action: "reservation.checked_out",
            category: "reservation",
            entityId: reservation.id,
            summary: `Checked out ${reservation.guestName} from room ${reservation.roomNumber}${shortenStay ? ` (early — billed ${reservation.totalNights} night${reservation.totalNights === 1 ? "" : "s"})` : ""}`,
            metadata: { room: reservation.roomNumber },
        });
        res.status(200).json(reservation);
    } catch (err) {
        next(err);
    }
}

export async function noShowReservationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = reservationIdParamSchema.parse(req.params);
        const reservation = await markReservationNoShow(organizationId, id);
        await logActivity(req, {
            action: "reservation.no_show",
            category: "reservation",
            entityId: reservation.id,
            summary: `Marked ${reservation.guestName} as no-show (room ${reservation.roomNumber})`,
            metadata: { room: reservation.roomNumber },
        });
        res.status(200).json(reservation);
    } catch (err) {
        next(err);
    }
}

export async function moveRoomHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = reservationIdParamSchema.parse(req.params);
        const { roomId } = moveRoomSchema.parse(req.body);
        const { reservation, fromRoom } = await moveReservationRoom(organizationId, id, roomId);
        await logActivity(req, {
            action: "reservation.room_moved",
            category: "reservation",
            entityId: reservation.id,
            summary: `Moved ${reservation.guestName} from room ${fromRoom} to room ${reservation.roomNumber}`,
        });
        res.status(200).json(reservation);
    } catch (err) {
        next(err);
    }
}

export async function calendarHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const query = calendarQuerySchema.parse(req.query);
        res.status(200).json(await getAvailabilityCalendar(organizationId, query));
    } catch (err) {
        next(err);
    }
}

export async function createGroupHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const input = createGroupReservationSchema.parse(req.body);
        const result = await createGroupReservation(organizationId, input);
        const rooms = result.reservations.map((r) => r.roomNumber).join(", ");
        await logActivity(req, {
            action: "reservation.group_created",
            category: "reservation",
            entityId: result.group.id,
            summary: `Booked group "${result.group.name}" — ${result.reservations.length} rooms (${rooms}) for ${input.guestName}, ${input.checkInDate} → ${input.checkOutDate}`,
            metadata: { rooms },
        });
        res.status(201).json(result);
    } catch (err) {
        next(err);
    }
}

export async function groupActionHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { groupId, action } = groupActionParamSchema.parse(req.params);
        const result = await transitionGroup(organizationId, groupId, action);
        if (result.changed.length > 0) {
            await logActivity(req, {
                action:
                    action === "confirm"
                        ? "reservation.group_confirmed"
                        : "reservation.group_cancelled",
                category: "reservation",
                entityId: groupId,
                summary: `${action === "confirm" ? "Confirmed" : "Cancelled"} ${result.changed.length} room${result.changed.length === 1 ? "" : "s"} of group "${result.name}"`,
            });
        }
        res.status(200).json({ changed: result.changed.length, skipped: result.skipped });
    } catch (err) {
        next(err);
    }
}

export async function sendConfirmationHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = reservationIdParamSchema.parse(req.params);
        const result = await sendBookingConfirmation(organizationId, id);
        const via = sentChannels(result);
        if (via) {
            const r = await getReservation(organizationId, id);
            await logActivity(req, {
                action: "reservation.confirmation_sent",
                category: "reservation",
                entityId: id,
                summary: `Sent ${r.guestName} a booking confirmation by ${via}`,
            });
        }
        res.status(200).json(result);
    } catch (err) {
        next(err);
    }
}
