import { listWindow, type ListPage } from "../../core/pagination.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../core/errors.js";
import {
    formatCalendarDate,
    computeNights,
    stayRoomTotal,
} from "../reservations/reservation.service.js";
import type { GuestListQuery, UpdateGuestInput } from "./guest.schema.js";
import type {
    GuestListItem,
    GuestListResult,
    GuestProfile,
    GuestReservationHistoryItem,
} from "./guest.types.js";

type GuestRow = Prisma.GuestGetPayload<object>;

function toProfile(guest: GuestRow): GuestProfile {
    return {
        id: guest.id,
        name: guest.name,
        phone: guest.phone,
        email: guest.email,
        nationality: guest.nationality,
        idType: guest.idType,
        idNumber: guest.idNumber,
        dateOfBirth: guest.dateOfBirth ? formatCalendarDate(guest.dateOfBirth) : null,
        address: guest.address,
        notes: guest.notes,
    };
}

const RECENT_RESERVATIONS_LIMIT = 10;

const WITH_ROOM = {
    room: {
        select: { roomNumber: true, roomType: { select: { id: true, name: true } } },
    },
};

type ReservationWithRoom = Prisma.ReservationGetPayload<{ include: typeof WITH_ROOM }>;

function toHistoryItem(reservation: ReservationWithRoom): GuestReservationHistoryItem {
    return {
        id: reservation.id,
        roomNumber: reservation.room.roomNumber,
        roomType: reservation.room.roomType,
        checkInDate: formatCalendarDate(reservation.checkInDate),
        checkOutDate: formatCalendarDate(reservation.checkOutDate),
        status: reservation.status,
        totalAmount: stayRoomTotal(reservation.nightlyRates).toString(),
    };
}

function buildSearchFilter(search: string | undefined): Prisma.GuestWhereInput {
    if (!search) return {};
    return {
        OR: [
            { name: { contains: search, mode: "insensitive" } },
            // The canonical stored phone is +8801XXXXXXXXX (see Guest.phone) —
            // a plain substring match already works for every input shape a
            // front-desk user would type (local "01...", "+8801...", or
            // "8801..."), so no extra normalization is needed here.
            { phone: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
        ],
    };
}

export async function listGuests(
    organizationId: string,
    query: GuestListQuery,
): Promise<GuestListResult> {
    const { search, page, pageSize } = query;
    const where: Prisma.GuestWhereInput = { organizationId, ...buildSearchFilter(search) };

    const [total, guests] = await Promise.all([
        prisma.guest.count({ where }),
        prisma.guest.findMany({
            where,
            orderBy: [{ name: "asc" }, { id: "asc" }],
            skip: (page - 1) * pageSize,
            take: pageSize,
        }),
    ]);

    // One extra query for every reservation belonging to *this page's*
    // guests, aggregated in JS — avoids N+1 (one query per guest) while
    // still computing totalNights, which isn't a plain column Prisma can
    // sum/groupBy over directly (it's derived from checkIn/checkOut).
    const guestIds = guests.map((guest) => guest.id);
    const stays = guestIds.length
        ? await prisma.reservation.findMany({
              where: { organizationId, guestId: { in: guestIds } },
              select: { guestId: true, checkInDate: true, checkOutDate: true },
          })
        : [];

    const statsByGuest = new Map<
        string,
        { reservationCount: number; totalNights: number; lastCheckIn: Date }
    >();
    for (const stay of stays) {
        const existing = statsByGuest.get(stay.guestId);
        const nights = computeNights(stay.checkInDate, stay.checkOutDate);
        if (existing) {
            existing.reservationCount += 1;
            existing.totalNights += nights;
            if (stay.checkInDate > existing.lastCheckIn) existing.lastCheckIn = stay.checkInDate;
        } else {
            statsByGuest.set(stay.guestId, {
                reservationCount: 1,
                totalNights: nights,
                lastCheckIn: stay.checkInDate,
            });
        }
    }

    const data: GuestListItem[] = guests.map((guest) => {
        const stats = statsByGuest.get(guest.id);
        return {
            id: guest.id,
            name: guest.name,
            phone: guest.phone,
            email: guest.email,
            reservationCount: stats?.reservationCount ?? 0,
            totalNights: stats?.totalNights ?? 0,
            lastReservationDate: stats ? formatCalendarDate(stats.lastCheckIn) : null,
        };
    });

    return {
        data,
        pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    };
}

export async function getGuest(organizationId: string, id: string, page?: ListPage) {
    const guest = await prisma.guest.findFirst({ where: { id, organizationId } });
    if (!guest) throw new AppError(404, "Guest not found");

    // Minimal fields for every one of this guest's reservations, to compute
    // exact aggregates — kept separate from the capped "recent" query below
    // so the summary numbers stay correct even when history is truncated.
    const allStays = await prisma.reservation.findMany({
        where: { guestId: guest.id, organizationId },
        select: { checkInDate: true, checkOutDate: true },
    });
    const totalNights = allStays.reduce(
        (sum, stay) => sum + computeNights(stay.checkInDate, stay.checkOutDate),
        0,
    );
    const lastCheckIn = allStays.reduce<Date | null>(
        (latest, stay) => (!latest || stay.checkInDate > latest ? stay.checkInDate : latest),
        null,
    );

    const where = { guestId: guest.id, organizationId };
    const { rows: recent, pagination } = await listWindow(page, RECENT_RESERVATIONS_LIMIT, (window) =>
        prisma.reservation.findMany({
            where,
            include: WITH_ROOM,
            orderBy: [{ checkInDate: "desc" }, { id: "desc" }],
            ...window,
        }), async () => allStays.length);

    return {
        guest: toProfile(guest),
        summary: {
            reservationCount: allStays.length,
            totalNights,
            lastReservationDate: lastCheckIn ? formatCalendarDate(lastCheckIn) : null,
        },
        reservations: recent.map(toHistoryItem),
        pagination,
    };
}

// Edits the guest's profile. Past reservations keep their name/phone/email
// snapshot (what was true at booking time); only the profile changes.
export async function updateGuest(
    organizationId: string,
    id: string,
    input: UpdateGuestInput,
): Promise<GuestProfile> {
    const existing = await prisma.guest.findFirst({ where: { id, organizationId } });
    if (!existing) throw new AppError(404, "Guest not found");

    const { dateOfBirth, ...rest } = input;
    const data: Prisma.GuestUpdateInput = { ...rest };
    if (dateOfBirth !== undefined) {
        data.dateOfBirth = dateOfBirth === null ? null : new Date(`${dateOfBirth}T00:00:00.000Z`);
    }
    // Clearing one half of the ID pair clears the other (DB CHECK).
    if (input.idType === null || input.idNumber === null) {
        data.idType = null;
        data.idNumber = null;
    }
    try {
        return toProfile(await prisma.guest.update({ where: { id }, data }));
    } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
            const target = JSON.stringify(err.meta ?? {});
            throw new AppError(
                409,
                target.includes("phone")
                    ? "Another guest already has this phone number — merge the two profiles instead."
                    : "Another guest already has this ID document — merge the two profiles instead.",
            );
        }
        throw err;
    }
}

// Likely duplicates of a guest: same name, email, or ID document.
export async function findDuplicateGuests(
    organizationId: string,
    id: string,
): Promise<GuestProfile[]> {
    const guest = await prisma.guest.findFirst({ where: { id, organizationId } });
    if (!guest) throw new AppError(404, "Guest not found");
    const or: Prisma.GuestWhereInput[] = [{ name: { equals: guest.name, mode: "insensitive" } }];
    if (guest.email) or.push({ email: { equals: guest.email, mode: "insensitive" } });
    if (guest.idNumber) or.push({ idNumber: guest.idNumber });
    const rows = await prisma.guest.findMany({
        where: { organizationId, id: { not: id }, OR: or },
        take: 10,
        orderBy: { createdAt: "asc" },
    });
    return rows.map(toProfile);
}

/**
 * Folds `duplicateId` into `keepId`: its reservations move over, any profile
 * field the kept guest is missing is filled from the duplicate, and the
 * duplicate is deleted — all in one transaction.
 */
export async function mergeGuests(
    organizationId: string,
    keepId: string,
    duplicateId: string,
): Promise<{ kept: GuestProfile; removed: GuestProfile; movedReservations: number }> {
    if (keepId === duplicateId) throw new AppError(422, "Choose a different guest to merge.");
    return prisma.$transaction(async (tx) => {
        const [keep, dup] = await Promise.all([
            tx.guest.findFirst({ where: { id: keepId, organizationId } }),
            tx.guest.findFirst({ where: { id: duplicateId, organizationId } }),
        ]);
        if (!keep || !dup) throw new AppError(404, "Guest not found");

        const { count } = await tx.reservation.updateMany({
            where: { guestId: dup.id, organizationId },
            data: { guestId: keep.id },
        });
        // Delete first so the duplicate's ID document can move to the kept
        // profile without tripping the per-hotel unique index.
        await tx.guest.delete({ where: { id: dup.id } });
        const takeIdFromDup = !keep.idNumber && dup.idNumber;
        const kept = await tx.guest.update({
            where: { id: keep.id },
            data: {
                email: keep.email ?? dup.email,
                nationality: keep.nationality ?? dup.nationality,
                dateOfBirth: keep.dateOfBirth ?? dup.dateOfBirth,
                address: keep.address ?? dup.address,
                notes: [keep.notes, dup.notes].filter(Boolean).join("\n\n") || null,
                ...(takeIdFromDup ? { idType: dup.idType, idNumber: dup.idNumber } : {}),
            },
        });
        return { kept: toProfile(kept), removed: toProfile(dup), movedReservations: count };
    });
}
