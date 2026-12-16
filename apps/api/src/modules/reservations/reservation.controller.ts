import { optionalListPage } from "../../core/pagination.js";
import { Controller, Get, Post, Patch, Req, HttpCode } from "@nestjs/common";
import type { Request } from "express";
import { UseRequestGuards } from "../../core/request-guards.js";
import { ScopedController } from "../../core/scoped.controller.js";
import { requireSession } from "../../middlewares/require-session.js";
import {
    requireTenantContext,
    requireReservationMutationAccess,
    requireRoomRead,
    type TenantScopedRequest,
} from "../../middlewares/require-tenant-context.js";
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
    listReservationsPage,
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
import { logActivity } from "../../lib/activity.js";
import { sendBookingConfirmation, sentChannels } from "../notifications/guest-notify.js";
import { logger } from "../../core/logger.js";

@Controller("api/reservations")
@UseRequestGuards(requireSession, requireTenantContext)
export class ReservationController extends ScopedController {
    @Get()
    async listReservations(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { rows: reservations, pagination } = await listReservationsPage(organizationId, optionalListPage(req.query));
        return { reservations, pagination };
    }

    // Two path segments, so this never collides with the single-segment `/:id`
    // below — must still be registered first for clarity.
    @Get("guests/lookup")
    async lookupGuestByPhone(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { phone } = guestLookupQuerySchema.parse(req.query);
        const guest = await findGuestByPhone(organizationId, phone);
        return { guest };
    }

    @Get("calendar")
    @UseRequestGuards(requireRoomRead)
    async calendar(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const query = calendarQuerySchema.parse(req.query);
        return await getAvailabilityCalendar(organizationId, query);
    }

    @Get(":id")
    async getReservation(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = reservationIdParamSchema.parse(req.params);
        const reservation = await getReservation(organizationId, id);
        return reservation;
    }

    @Post()
    @UseRequestGuards(requireReservationMutationAccess)
    async createReservation(@Req() req: Request) {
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
        return reservation;
    }

    @Post("groups")
    @UseRequestGuards(requireReservationMutationAccess)
    async createGroup(@Req() req: Request) {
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
        return result;
    }

    @Post("groups/:groupId/:action")
    @HttpCode(200)
    @UseRequestGuards(requireReservationMutationAccess)
    async groupAction(@Req() req: Request) {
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
        return { changed: result.changed.length, skipped: result.skipped };
    }

    @Patch(":id")
    @UseRequestGuards(requireReservationMutationAccess)
    async updateReservation(@Req() req: Request) {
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
        return reservation;
    }

    @Post(":id/cancel")
    @HttpCode(200)
    @UseRequestGuards(requireReservationMutationAccess)
    async cancelReservation(@Req() req: Request) {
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
        return reservation;
    }

    @Post(":id/confirm")
    @HttpCode(200)
    @UseRequestGuards(requireReservationMutationAccess)
    async confirmReservation(@Req() req: Request) {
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
        return reservation;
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
    }

    @Post(":id/check-in")
    @HttpCode(200)
    @UseRequestGuards(requireReservationMutationAccess)
    async checkInReservation(@Req() req: Request) {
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
        return reservation;
    }

    @Post(":id/check-out")
    @HttpCode(200)
    @UseRequestGuards(requireReservationMutationAccess)
    async checkOutReservation(@Req() req: Request) {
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
        return reservation;
    }

    @Post(":id/no-show")
    @HttpCode(200)
    @UseRequestGuards(requireReservationMutationAccess)
    async noShowReservation(@Req() req: Request) {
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
        return reservation;
    }

    @Post(":id/move-room")
    @HttpCode(200)
    @UseRequestGuards(requireReservationMutationAccess)
    async moveRoom(@Req() req: Request) {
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
        return reservation;
    }

    @Post(":id/send-confirmation")
    @HttpCode(200)
    @UseRequestGuards(requireReservationMutationAccess)
    async sendConfirmation(@Req() req: Request) {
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
        return result;
    }
}
