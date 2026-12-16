import { listWindow, type ListPage } from "../../core/pagination.js";
import { Prisma } from "../../generated/prisma/client.js";
import type { ReservationStatus, RoomStatus } from "../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../core/errors.js";
import { normalizeBangladeshPhone } from "../../lib/phone.js";
import { addBusinessDays, todayBusinessDate } from "../../lib/business-date.js";
import type {
    CreateGroupReservationInput,
    CreateReservationInput,
    UpdateReservationInput,
} from "./reservation.schema.js";
import type { GuestSummary, ReservationDetail } from "./reservation.types.js";
import { assertSelectablePlan, priceNights } from "../rate-plans/rate-plan.service.js";
import { snapshotByDate } from "../rate-plans/pricing.js";

// Only these statuses represent an active booking that occupies the room.
// Reused everywhere availability is decided (create, update, future
// check-in/out) so the rule lives in exactly one place.
const BLOCKING_STATUSES: ReservationStatus[] = ["PENDING", "CONFIRMED", "CHECKED_IN"];

// Server-authoritative lifecycle: the client can only trigger one of these
// named actions, never PATCH an arbitrary status. Each entry lists the
// statuses a reservation may transition FROM for that action.
export type LifecycleAction = "confirm" | "check-in" | "check-out" | "cancel" | "no-show";

const LIFECYCLE_TRANSITIONS: Record<
    LifecycleAction,
    { to: ReservationStatus; from: ReadonlySet<ReservationStatus> }
> = {
    confirm: { to: "CONFIRMED", from: new Set(["PENDING"]) },
    "check-in": { to: "CHECKED_IN", from: new Set(["CONFIRMED"]) },
    "check-out": { to: "CHECKED_OUT", from: new Set(["CHECKED_IN"]) },
    cancel: { to: "CANCELLED", from: new Set(["PENDING", "CONFIRMED"]) },
    "no-show": { to: "NO_SHOW", from: new Set(["PENDING", "CONFIRMED"]) },
};

// Housekeeping states in which a room is physically ready to hand to an
// arriving guest. Booking never looks at this (a room that's DIRTY today
// will be cleaned before a future arrival); only check-in does.
const READY_FOR_CHECK_IN: ReadonlySet<RoomStatus> = new Set(["CLEAN", "INSPECTED"]);

const ROOM_NOT_READY_REASON: Record<RoomStatus, string> = {
    CLEAN: "",
    INSPECTED: "",
    DIRTY: "is dirty and hasn't been cleaned yet",
    CLEANING: "is still being cleaned",
    OUT_OF_SERVICE: "is out of service — move this reservation to another room",
};

const WITH_ROOM = {
    room: {
        select: {
            id: true,
            roomNumber: true,
            status: true,
            roomType: { select: { id: true, name: true } },
        },
    },
    guest: { select: { id: true, name: true, phone: true, email: true } },
    ratePlan: { select: { id: true, name: true } },
    group: { select: { id: true, name: true } },
};

type ReservationWithRoom = Prisma.ReservationGetPayload<{ include: typeof WITH_ROOM }>;

function parseCalendarDate(value: string): Date {
    return new Date(`${value}T00:00:00.000Z`);
}

// Exported for reuse by the Guests module, which needs the exact same
// calendar-date formatting and nights calculation for its reservation
// history / summary aggregates.
export function formatCalendarDate(date: Date): string {
    return date.toISOString().slice(0, 10);
}

export function computeNights(checkIn: Date, checkOut: Date): number {
    return Math.round((checkOut.getTime() - checkIn.getTime()) / 86_400_000);
}

/** The room charge: the sum of the per-night snapshot rates. */
export function stayRoomTotal(nightlyRates: readonly Prisma.Decimal[]): Prisma.Decimal {
    return nightlyRates.reduce((sum, rate) => sum.plus(rate), new Prisma.Decimal(0));
}

function toDetail(reservation: ReservationWithRoom): ReservationDetail {
    const nights = computeNights(reservation.checkInDate, reservation.checkOutDate);
    const totalAmount = stayRoomTotal(reservation.nightlyRates);
    return {
        id: reservation.id,
        roomId: reservation.room.id,
        roomNumber: reservation.room.roomNumber,
        roomStatus: reservation.room.status,
        roomType: reservation.room.roomType,
        guest: reservation.guest,
        guestName: reservation.guestName,
        guestEmail: reservation.guestEmail,
        guestPhone: reservation.guestPhone,
        checkInDate: formatCalendarDate(reservation.checkInDate),
        checkOutDate: formatCalendarDate(reservation.checkOutDate),
        totalNights: nights,
        nightlyRate: reservation.nightlyRate.toString(),
        nightlyRates: reservation.nightlyRates.map((r) => r.toFixed(2)),
        ratePlan: reservation.ratePlan,
        group: reservation.group,
        totalAmount: totalAmount.toString(),
        status: reservation.status,
        notes: reservation.notes,
        createdAt: reservation.createdAt.toISOString(),
        updatedAt: reservation.updatedAt.toISOString(),
    };
}

export async function listReservations(organizationId: string): Promise<ReservationDetail[]> {
    return (await listReservationsPage(organizationId)).rows;
}

export async function listReservationsPage(organizationId: string, page?: ListPage) {
    const where = { organizationId };
    const { rows: reservations, pagination } = await listWindow(page, 500, (window) =>
        prisma.reservation.findMany({
            where,
            include: WITH_ROOM,
            orderBy: [{ checkInDate: "asc" }, { id: "asc" }],
            ...window,
        }), () => prisma.reservation.count({ where }));
    const rows = reservations.map(toDetail);
    return { rows, pagination };
}

export async function getReservation(
    organizationId: string,
    id: string,
): Promise<ReservationDetail> {
    const reservation = await prisma.reservation.findFirst({
        where: { id, organizationId },
        include: WITH_ROOM,
    });
    if (!reservation) throw new AppError(404, "Reservation not found");
    return toDetail(reservation);
}

// Locks the Room row for the duration of the transaction so two concurrent
// booking attempts for the same room can't both pass the availability check
// before either inserts — the second waits for the first's transaction to
// commit (or roll back), then re-evaluates availability itself.
// ponytail: per-room lock via SELECT ... FOR UPDATE, not a DB exclusion
// constraint — simplest thing that gives "at most one booking wins" under
// concurrency; revisit if reservation volume ever needs finer-grained
// locking than one room at a time.
async function lockRoomRow(tx: Prisma.TransactionClient, roomId: string): Promise<void> {
    await tx.$queryRaw`SELECT id FROM room WHERE id = ${roomId} FOR UPDATE`;
}

async function assertRoomAvailable(
    tx: Prisma.TransactionClient,
    roomId: string,
    roomNumber: string,
    checkIn: Date,
    checkOut: Date,
    excludeReservationId?: string,
): Promise<void> {
    const conflict = await tx.reservation.findFirst({
        where: {
            roomId,
            status: { in: BLOCKING_STATUSES },
            checkInDate: { lt: checkOut },
            checkOutDate: { gt: checkIn },
            ...(excludeReservationId ? { id: { not: excludeReservationId } } : {}),
        },
        select: { id: true },
    });
    if (conflict) {
        throw new AppError(409, `Room ${roomNumber} is not available for the selected dates.`);
    }

    // Scheduled maintenance makes the room unbookable for its window, the
    // same way an overlapping booking does. room.service.ts enforces the
    // reverse (no block over an existing booking) under the same room lock.
    const block = await tx.roomBlock.findFirst({
        where: { roomId, startDate: { lt: checkOut }, endDate: { gt: checkIn } },
        select: { startDate: true, endDate: true, reason: true },
        orderBy: { startDate: "asc" },
    });
    if (block) {
        throw new AppError(
            409,
            `Room ${roomNumber} is blocked for maintenance (${block.reason}) from ${formatCalendarDate(block.startDate)} to ${formatCalendarDate(block.endDate)}.`,
        );
    }
}

// Housekeeping status is a separate concern from availability (see
// schema.prisma's RoomStatus doc comment) — this is the one exception:
// OUT_OF_SERVICE must never be assignable to a new/updated reservation.
// Every other status (CLEAN/DIRTY/CLEANING/INSPECTED) leaves the existing
// overlap-based availability behavior untouched.
function assertRoomOperational(roomStatus: RoomStatus, roomNumber: string): void {
    if (roomStatus === "OUT_OF_SERVICE") {
        throw new AppError(409, `Room ${roomNumber} is out of service and cannot be assigned.`);
    }
}

// Finds or creates the Guest for this (organization, normalized phone),
// always refreshing the name and — only when a non-empty email was
// actually supplied — the email. Postgres's native ON CONFLICT (what
// Prisma's upsert compiles to here) makes this atomic: concurrent requests
// for the same brand-new phone can't create two Guest rows, the
// `@@unique([organizationId, phone])` constraint arbitrates it the same way
// the Room-row lock arbitrates double-booking above.
async function upsertGuest(
    tx: Prisma.TransactionClient,
    organizationId: string,
    phone: string,
    name: string,
    email: string | undefined,
): Promise<GuestSummary> {
    return tx.guest.upsert({
        where: { organizationId_phone: { organizationId, phone } },
        create: { organizationId, phone, name, email: email ?? null },
        update: { name, ...(email !== undefined ? { email } : {}) },
        select: { id: true, name: true, phone: true, email: true },
    });
}

export async function findGuestByPhone(
    organizationId: string,
    rawPhone: string,
): Promise<GuestSummary | null> {
    const phone = normalizeBangladeshPhone(rawPhone);
    if (!phone) return null;
    return prisma.guest.findUnique({
        where: { organizationId_phone: { organizationId, phone } },
        select: { id: true, name: true, phone: true, email: true },
    });
}

export async function createReservation(
    organizationId: string,
    input: CreateReservationInput,
): Promise<ReservationDetail> {
    return prisma.$transaction(async (tx) => {
        await lockRoomRow(tx, input.roomId);
        return createInTransaction(tx, organizationId, input);
    });
}

// The room row must already be locked by the caller.
async function createInTransaction(
    tx: Prisma.TransactionClient,
    organizationId: string,
    input: CreateReservationInput,
    groupId: string | null = null,
): Promise<ReservationDetail> {
    const checkInDate = parseCalendarDate(input.checkInDate);
    const checkOutDate = parseCalendarDate(input.checkOutDate);
    const room = await tx.room.findFirst({
        where: { id: input.roomId, organizationId },
        include: { roomType: { select: { basePrice: true } } },
    });
    if (!room) throw new AppError(404, "Room not found");
    assertRoomOperational(room.status, room.roomNumber);

    await assertRoomAvailable(tx, room.id, room.roomNumber, checkInDate, checkOutDate);
    await assertSelectablePlan(tx, organizationId, input.ratePlanId);
    const nights = await priceNights(tx, organizationId, {
        roomTypeId: room.roomTypeId,
        base: room.roomType.basePrice,
        checkIn: input.checkInDate,
        checkOut: input.checkOutDate,
        ratePlanId: input.ratePlanId,
    });

    const guest = await upsertGuest(
        tx,
        organizationId,
        input.guestPhone,
        input.guestName,
        input.guestEmail,
    );

    const reservation = await tx.reservation.create({
        data: {
            organizationId,
            roomId: room.id,
            guestId: guest.id,
            guestName: input.guestName,
            guestEmail: input.guestEmail ?? null,
            guestPhone: input.guestPhone,
            checkInDate,
            checkOutDate,
            notes: input.notes,
            nightlyRate: room.roomType.basePrice,
            nightlyRates: nights.map((n) => n.rate),
            ratePlanId: input.ratePlanId ?? null,
            groupId,
            status: "PENDING",
        },
        include: WITH_ROOM,
    });
    return toDetail(reservation);
}

// ─── Group bookings ─────────────────────────────────────────────────────────

/**
 * Books several rooms for the same guest and dates in one transaction — all
 * rooms or none. Rooms are locked in a fixed order so two group bookings
 * can't deadlock each other.
 */
export async function createGroupReservation(
    organizationId: string,
    input: CreateGroupReservationInput,
): Promise<{ group: { id: string; name: string }; reservations: ReservationDetail[] }> {
    return prisma.$transaction(async (tx) => {
        const roomIds = [...new Set(input.roomIds)].sort();
        for (const roomId of roomIds) await lockRoomRow(tx, roomId);
        const group = await tx.reservationGroup.create({
            data: { organizationId, name: input.name },
            select: { id: true, name: true },
        });
        // The shared stay details; each room gets its own reservation.
        const stay = {
            guestName: input.guestName,
            guestEmail: input.guestEmail,
            guestPhone: input.guestPhone,
            checkInDate: input.checkInDate,
            checkOutDate: input.checkOutDate,
            notes: input.notes,
            ratePlanId: input.ratePlanId,
        };
        const reservations: ReservationDetail[] = [];
        for (const roomId of roomIds) {
            reservations.push(
                await createInTransaction(tx, organizationId, { ...stay, roomId }, group.id),
            );
        }
        return { group, reservations };
    });
}

export type GroupAction = "confirm" | "cancel";

/**
 * Confirms or cancels every reservation in the group that can make that
 * move; the rest (already checked in, cancelled, …) are reported, not failed.
 */
export async function transitionGroup(
    organizationId: string,
    groupId: string,
    action: GroupAction,
): Promise<{ name: string; changed: ReservationDetail[]; skipped: number }> {
    const group = await prisma.reservationGroup.findFirst({
        where: { id: groupId, organizationId },
        select: { name: true, reservations: { select: { id: true, status: true } } },
    });
    if (!group) throw new AppError(404, "Group not found");
    const { from } = LIFECYCLE_TRANSITIONS[action];
    const changed: ReservationDetail[] = [];
    for (const r of group.reservations.filter((r) => from.has(r.status))) {
        changed.push(await transitionReservationStatus(organizationId, r.id, action));
    }
    return { name: group.name, changed, skipped: group.reservations.length - changed.length };
}

export async function updateReservation(
    organizationId: string,
    id: string,
    input: UpdateReservationInput,
): Promise<ReservationDetail> {
    return prisma.$transaction(async (tx) => {
        const existing = await tx.reservation.findFirst({
            where: { id, organizationId },
            include: WITH_ROOM,
        });
        if (!existing) throw new AppError(404, "Reservation not found");

        // Once the guest is in, the arrival date is history and a room change
        // is a move (moveReservationRoom: readiness checks, old room → DIRTY).
        // A finished stay's dates and room are history too.
        if (
            existing.status === "CHECKED_IN" &&
            (input.checkInDate !== undefined || input.roomId !== undefined)
        ) {
            throw new AppError(
                409,
                "The guest is already checked in — only the departure date can change. Use Move room to change rooms.",
            );
        }
        if (
            ["CHECKED_OUT", "CANCELLED", "NO_SHOW"].includes(existing.status) &&
            (input.checkInDate !== undefined ||
                input.checkOutDate !== undefined ||
                input.roomId !== undefined)
        ) {
            throw new AppError(
                409,
                "This stay is closed — its dates and room can't change anymore.",
            );
        }

        // The invoice snapshotted the room charge from these dates and this
        // room — changing them afterwards would make the stay disagree with
        // its bill. Guest contact/notes edits stay allowed.
        const stayChanging =
            input.roomId !== undefined ||
            input.checkInDate !== undefined ||
            input.checkOutDate !== undefined ||
            input.ratePlanId !== undefined;
        if (stayChanging) {
            const invoice = await tx.invoice.findFirst({
                where: { reservationId: id, voidedAt: null },
                select: { number: true },
            });
            if (invoice) {
                throw new AppError(
                    409,
                    `Invoice ${invoice.number} has been issued — the room and dates can't change anymore.`,
                );
            }
        }

        const targetRoomId = input.roomId ?? existing.roomId;
        await lockRoomRow(tx, targetRoomId);

        let targetRoom = existing.room;
        if (input.roomId !== undefined && input.roomId !== existing.roomId) {
            const room = await tx.room.findFirst({
                where: { id: input.roomId, organizationId },
                select: {
                    id: true,
                    roomNumber: true,
                    status: true,
                    roomType: { select: { id: true, name: true, basePrice: true } },
                },
            });
            if (!room) throw new AppError(404, "Room not found");
            // Only gated when actually *changing* to a different room — an
            // existing reservation keeping its current (possibly since-marked
            // OUT_OF_SERVICE) room must stay editable, per the room-status
            // foundation's UX rule.
            assertRoomOperational(room.status, room.roomNumber);
            targetRoom = room;
        }

        const checkInDate = input.checkInDate
            ? parseCalendarDate(input.checkInDate)
            : existing.checkInDate;
        const checkOutDate = input.checkOutDate
            ? parseCalendarDate(input.checkOutDate)
            : existing.checkOutDate;
        if (checkOutDate <= checkInDate) {
            throw new AppError(422, "Check-out date must be after check-in date");
        }

        const availabilityMustBeRechecked =
            input.roomId !== undefined ||
            input.checkInDate !== undefined ||
            input.checkOutDate !== undefined;
        if (availabilityMustBeRechecked) {
            await assertRoomAvailable(
                tx,
                targetRoom.id,
                targetRoom.roomNumber,
                checkInDate,
                checkOutDate,
                existing.id,
            );
        }

        const data: Prisma.ReservationUpdateInput = { checkInDate, checkOutDate };

        // Reprice: a different room type or rate plan prices the whole stay
        // afresh; otherwise nights already on the booking keep their rate and
        // only added nights are priced (extend stay, earlier arrival).
        if (stayChanging) {
            const ratePlanId =
                input.ratePlanId !== undefined ? input.ratePlanId : existing.ratePlanId;
            if (input.ratePlanId !== undefined) {
                await assertSelectablePlan(tx, organizationId, input.ratePlanId);
                data.ratePlan = input.ratePlanId
                    ? { connect: { id: input.ratePlanId } }
                    : { disconnect: true };
            }
            // Added nights are priced at today's base price and plans.
            const typeChanged = targetRoom.roomType.id !== existing.room.roomType.id;
            const { basePrice: base } = await tx.roomType.findUniqueOrThrow({
                where: { id: targetRoom.roomType.id },
                select: { basePrice: true },
            });
            const nights = await priceNights(tx, organizationId, {
                roomTypeId: targetRoom.roomType.id,
                base,
                checkIn: formatCalendarDate(checkInDate),
                checkOut: formatCalendarDate(checkOutDate),
                ratePlanId,
                keep:
                    typeChanged || input.ratePlanId !== undefined
                        ? undefined
                        : snapshotByDate(
                              formatCalendarDate(existing.checkInDate),
                              existing.nightlyRates,
                          ),
            });
            data.nightlyRates = nights.map((n) => n.rate);
            data.nightlyRate = base;
        }
        if (input.roomId !== undefined) data.room = { connect: { id: targetRoom.id } };
        if (input.notes !== undefined) data.notes = input.notes;

        // Guest fields all resolve through the same find-or-create as
        // creation, keyed on the (possibly unchanged) phone — this is what
        // relinks the reservation to a different Guest when the phone
        // changes, and what keeps name/email edits in sync with the Guest
        // record otherwise. Never touches Guest at all when none of these
        // three fields were part of the request.
        const guestFieldsChanged =
            input.guestName !== undefined ||
            input.guestEmail !== undefined ||
            input.guestPhone !== undefined;
        if (guestFieldsChanged) {
            const phone = input.guestPhone ?? existing.guestPhone;
            const name = input.guestName ?? existing.guestName;
            const email = input.guestEmail !== undefined ? input.guestEmail : undefined;

            const guest = await upsertGuest(tx, organizationId, phone, name, email);

            data.guest = { connect: { id: guest.id } };
            data.guestName = name;
            data.guestPhone = phone;
            // Follow the resolved Guest's actual email when the request
            // didn't specify one — matters when the phone changed and the
            // snapshot must not keep carrying the *previous* guest's email.
            data.guestEmail = input.guestEmail !== undefined ? input.guestEmail : guest.email;
        }

        const updated = await tx.reservation.update({ where: { id }, data, include: WITH_ROOM });
        return toDetail(updated);
    });
}

// Check-in is the one point where housekeeping state meets the booking:
// the room must be physically ready, and nobody else may still be in it
// (e.g. a previous guest who overstayed and hasn't been checked out).
async function assertRoomReadyForCheckIn(
    tx: Prisma.TransactionClient,
    reservationId: string,
    roomId: string,
    checkInDate: Date,
): Promise<void> {
    // Arrival day or later only (Asia/Dhaka business date). An early arrival
    // is a date change — edit the reservation, which re-runs availability —
    // not a silent check-in that could collide with the previous booking.
    const arrival = formatCalendarDate(checkInDate);
    if (arrival > todayBusinessDate()) {
        throw new AppError(
            409,
            `Check-in opens on the arrival date (${arrival}). For an early arrival, change the check-in date first.`,
        );
    }

    const room = await tx.room.findUniqueOrThrow({
        where: { id: roomId },
        select: { roomNumber: true, status: true },
    });
    if (!READY_FOR_CHECK_IN.has(room.status)) {
        throw new AppError(
            409,
            `Room ${room.roomNumber} ${ROOM_NOT_READY_REASON[room.status]}. It must be Clean or Inspected before check-in.`,
        );
    }

    const occupant = await tx.reservation.findFirst({
        where: { roomId, status: "CHECKED_IN", id: { not: reservationId } },
        select: { guestName: true },
    });
    if (occupant) {
        throw new AppError(
            409,
            `Room ${room.roomNumber} is still occupied by ${occupant.guestName}. Check them out first.`,
        );
    }
}

// Every lifecycle action routes through here so the transition rules, the
// room-status side effects, and the room-locking (needed because
// cancel/no-show free up the room and must not race a concurrent create's
// availability check, and check-in/out read and write the room's own
// status) live in exactly one place.
export async function transitionReservationStatus(
    organizationId: string,
    id: string,
    action: LifecycleAction,
    options: { shortenStay?: boolean } = {},
): Promise<ReservationDetail> {
    const { to, from } = LIFECYCLE_TRANSITIONS[action];
    return prisma.$transaction(async (tx) => {
        const existing = await tx.reservation.findFirst({ where: { id, organizationId } });
        if (!existing) throw new AppError(404, "Reservation not found");
        if (!from.has(existing.status)) {
            throw new AppError(
                409,
                `Reservation cannot transition from ${existing.status} to ${to}.`,
            );
        }
        await lockRoomRow(tx, existing.roomId);

        if (action === "check-in") {
            await assertRoomReadyForCheckIn(tx, existing.id, existing.roomId, existing.checkInDate);
        }

        // A departed guest always leaves the room needing a clean — same
        // transaction, so the reservation and room can never disagree.
        // OUT_OF_SERVICE is left alone: maintenance outranks housekeeping.
        // Early departure: optionally bill only the nights actually stayed
        // (at least one). Must happen before the invoice snapshots the stay.
        let shortenedTo: Date | null = null;
        if (action === "check-out" && options.shortenStay) {
            const today = todayBusinessDate();
            if (today < formatCalendarDate(existing.checkOutDate)) {
                const invoice = await tx.invoice.findFirst({
                    where: { reservationId: existing.id, voidedAt: null },
                    select: { number: true },
                });
                if (invoice) {
                    throw new AppError(
                        409,
                        `Invoice ${invoice.number} was already issued for the full stay — void it first to bill fewer nights.`,
                    );
                }
                const minimum = new Date(existing.checkInDate);
                minimum.setUTCDate(minimum.getUTCDate() + 1);
                const todayDate = new Date(`${today}T00:00:00.000Z`);
                shortenedTo = todayDate > minimum ? todayDate : minimum;
            }
        }

        if (action === "check-out") {
            await tx.room.updateMany({
                where: { id: existing.roomId, status: { not: "OUT_OF_SERVICE" } },
                data: { status: "DIRTY" },
            });
        }

        const updated = await tx.reservation.update({
            where: { id },
            data: {
                status: to,
                ...(shortenedTo
                    ? {
                          checkOutDate: shortenedTo,
                          nightlyRates: existing.nightlyRates.slice(
                              0,
                              computeNights(existing.checkInDate, shortenedTo),
                          ),
                      }
                    : {}),
            },
            include: WITH_ROOM,
        });
        return toDetail(updated);
    });
}

/**
 * Moves an in-house guest to another room: the new room must be ready,
 * empty and free for the whole stay; the old room goes to housekeeping.
 * The nightly rate stays as booked (an upgrade charge is a folio charge).
 */
export async function moveReservationRoom(
    organizationId: string,
    id: string,
    roomId: string,
): Promise<{ reservation: ReservationDetail; fromRoom: string }> {
    return prisma.$transaction(async (tx) => {
        const existing = await tx.reservation.findFirst({
            where: { id, organizationId },
            include: WITH_ROOM,
        });
        if (!existing) throw new AppError(404, "Reservation not found");
        if (existing.status !== "CHECKED_IN") {
            throw new AppError(
                409,
                "Only a checked-in guest can be moved — edit the reservation instead.",
            );
        }
        if (existing.roomId === roomId) throw new AppError(422, "Choose a different room.");

        // Lock both rooms in a fixed order so two moves can't deadlock.
        for (const lockId of [existing.roomId, roomId].sort()) await lockRoomRow(tx, lockId);

        const target = await tx.room.findFirst({
            where: { id: roomId, organizationId },
            select: { id: true, roomNumber: true },
        });
        if (!target) throw new AppError(404, "Room not found");
        await assertRoomReadyForCheckIn(tx, existing.id, target.id, existing.checkInDate);
        await assertRoomAvailable(
            tx,
            target.id,
            target.roomNumber,
            existing.checkInDate,
            existing.checkOutDate,
            existing.id,
        );

        await tx.room.updateMany({
            where: { id: existing.roomId, status: { not: "OUT_OF_SERVICE" } },
            data: { status: "DIRTY" },
        });
        const updated = await tx.reservation.update({
            where: { id },
            data: { room: { connect: { id: target.id } } },
            include: WITH_ROOM,
        });
        return { reservation: toDetail(updated), fromRoom: existing.room.roomNumber };
    });
}

export const confirmReservation = (organizationId: string, id: string) =>
    transitionReservationStatus(organizationId, id, "confirm");
export const checkInReservation = (organizationId: string, id: string) =>
    transitionReservationStatus(organizationId, id, "check-in");
export const checkOutReservation = (
    organizationId: string,
    id: string,
    options: { shortenStay?: boolean } = {},
) => transitionReservationStatus(organizationId, id, "check-out", options);
export const cancelReservation = (organizationId: string, id: string) =>
    transitionReservationStatus(organizationId, id, "cancel");
export const markReservationNoShow = (organizationId: string, id: string) =>
    transitionReservationStatus(organizationId, id, "no-show");

// ─── Availability calendar ──────────────────────────────────────────────────

export interface CalendarData {
    from: string;
    to: string; // exclusive
    rooms: {
        id: string;
        roomNumber: string;
        floor: number;
        status: RoomStatus;
        roomType: { id: string; name: string };
    }[];
    stays: {
        id: string;
        roomId: string;
        guestName: string;
        status: ReservationStatus;
        checkInDate: string;
        checkOutDate: string;
    }[];
    blocks: { id: string; roomId: string; startDate: string; endDate: string; reason: string }[];
}

/**
 * Every room with the stays and maintenance blocks that touch
 * [from, from + days). Cancelled and no-show bookings don't hold a room, so
 * they're left out; checked-out stays stay visible as history.
 */
export async function getAvailabilityCalendar(
    organizationId: string,
    { from, days }: { from: string; days: number },
): Promise<CalendarData> {
    const to = addBusinessDays(from, days);
    const start = parseCalendarDate(from);
    const end = parseCalendarDate(to);
    const [rooms, stays, blocks] = await Promise.all([
        prisma.room.findMany({
            where: { organizationId },
            select: {
                id: true,
                roomNumber: true,
                floor: true,
                status: true,
                roomType: { select: { id: true, name: true } },
            },
            orderBy: [{ floor: "asc" }, { roomNumber: "asc" }],
        }),
        prisma.reservation.findMany({
            where: {
                organizationId,
                status: { in: [...BLOCKING_STATUSES, "CHECKED_OUT"] },
                checkInDate: { lt: end },
                checkOutDate: { gt: start },
            },
            select: {
                id: true,
                roomId: true,
                guestName: true,
                status: true,
                checkInDate: true,
                checkOutDate: true,
            },
        }),
        prisma.roomBlock.findMany({
            where: { organizationId, startDate: { lt: end }, endDate: { gt: start } },
            select: { id: true, roomId: true, startDate: true, endDate: true, reason: true },
        }),
    ]);
    return {
        from,
        to,
        rooms,
        stays: stays.map((s) => ({
            ...s,
            checkInDate: formatCalendarDate(s.checkInDate),
            checkOutDate: formatCalendarDate(s.checkOutDate),
        })),
        blocks: blocks.map((b) => ({
            ...b,
            startDate: formatCalendarDate(b.startDate),
            endDate: formatCalendarDate(b.endDate),
        })),
    };
}
