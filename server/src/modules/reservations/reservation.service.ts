import { Prisma } from "../../generated/prisma/client.js";
import type { ReservationStatus } from "../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../core/errors.js";
import type { CreateReservationInput, UpdateReservationInput } from "./reservation.schema.js";
import type { ReservationDetail } from "./reservation.types.js";

// Only these statuses represent an active booking that occupies the room.
// Reused everywhere availability is decided (create, update, future
// check-in/out) so the rule lives in exactly one place.
const BLOCKING_STATUSES: ReservationStatus[] = ["PENDING", "CONFIRMED", "CHECKED_IN"];

const CANCELLABLE_STATUSES: ReadonlySet<ReservationStatus> = new Set(["PENDING", "CONFIRMED"]);

const WITH_ROOM = {
    room: {
        select: { id: true, roomNumber: true, roomType: { select: { id: true, name: true } } },
    },
};

type ReservationWithRoom = Prisma.ReservationGetPayload<{ include: typeof WITH_ROOM }>;

function parseCalendarDate(value: string): Date {
    return new Date(`${value}T00:00:00.000Z`);
}

function formatCalendarDate(date: Date): string {
    return date.toISOString().slice(0, 10);
}

function computeNights(checkIn: Date, checkOut: Date): number {
    return Math.round((checkOut.getTime() - checkIn.getTime()) / 86_400_000);
}

function toDetail(reservation: ReservationWithRoom): ReservationDetail {
    const nights = computeNights(reservation.checkInDate, reservation.checkOutDate);
    const totalAmount = reservation.nightlyRate.times(nights);
    return {
        id: reservation.id,
        roomId: reservation.room.id,
        roomNumber: reservation.room.roomNumber,
        roomType: reservation.room.roomType,
        guestName: reservation.guestName,
        guestEmail: reservation.guestEmail,
        guestPhone: reservation.guestPhone,
        checkInDate: formatCalendarDate(reservation.checkInDate),
        checkOutDate: formatCalendarDate(reservation.checkOutDate),
        totalNights: nights,
        nightlyRate: reservation.nightlyRate.toString(),
        totalAmount: totalAmount.toString(),
        status: reservation.status,
        notes: reservation.notes,
        createdAt: reservation.createdAt.toISOString(),
        updatedAt: reservation.updatedAt.toISOString(),
    };
}

export async function listReservations(organizationId: string): Promise<ReservationDetail[]> {
    const reservations = await prisma.reservation.findMany({
        where: { organizationId },
        include: WITH_ROOM,
        orderBy: { checkInDate: "asc" },
        take: 500,
    });
    return reservations.map(toDetail);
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
}

export async function createReservation(
    organizationId: string,
    input: CreateReservationInput,
): Promise<ReservationDetail> {
    const checkInDate = parseCalendarDate(input.checkInDate);
    const checkOutDate = parseCalendarDate(input.checkOutDate);

    return prisma.$transaction(async (tx) => {
        await lockRoomRow(tx, input.roomId);

        const room = await tx.room.findFirst({
            where: { id: input.roomId, organizationId },
            include: { roomType: { select: { basePrice: true } } },
        });
        if (!room) throw new AppError(404, "Room not found");

        await assertRoomAvailable(tx, room.id, room.roomNumber, checkInDate, checkOutDate);

        const reservation = await tx.reservation.create({
            data: {
                organizationId,
                roomId: room.id,
                guestName: input.guestName,
                guestEmail: input.guestEmail,
                guestPhone: input.guestPhone,
                checkInDate,
                checkOutDate,
                notes: input.notes,
                nightlyRate: room.roomType.basePrice,
                status: "PENDING",
            },
            include: WITH_ROOM,
        });
        return toDetail(reservation);
    });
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

        const targetRoomId = input.roomId ?? existing.roomId;
        await lockRoomRow(tx, targetRoomId);

        let targetRoom = existing.room;
        if (input.roomId !== undefined && input.roomId !== existing.roomId) {
            const room = await tx.room.findFirst({
                where: { id: input.roomId, organizationId },
                select: {
                    id: true,
                    roomNumber: true,
                    roomType: { select: { id: true, name: true } },
                },
            });
            if (!room) throw new AppError(404, "Room not found");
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
        if (input.roomId !== undefined) data.room = { connect: { id: targetRoom.id } };
        if (input.guestName !== undefined) data.guestName = input.guestName;
        if (input.guestEmail !== undefined) data.guestEmail = input.guestEmail;
        if (input.guestPhone !== undefined) data.guestPhone = input.guestPhone;
        if (input.notes !== undefined) data.notes = input.notes;

        const updated = await tx.reservation.update({ where: { id }, data, include: WITH_ROOM });
        return toDetail(updated);
    });
}

export async function cancelReservation(
    organizationId: string,
    id: string,
): Promise<ReservationDetail> {
    const existing = await prisma.reservation.findFirst({ where: { id, organizationId } });
    if (!existing) throw new AppError(404, "Reservation not found");
    if (!CANCELLABLE_STATUSES.has(existing.status)) {
        throw new AppError(409, `Reservation cannot be cancelled from status ${existing.status}.`);
    }

    const updated = await prisma.reservation.update({
        where: { id },
        data: { status: "CANCELLED" },
        include: WITH_ROOM,
    });
    return toDetail(updated);
}
