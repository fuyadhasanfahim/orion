import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../core/errors.js";
import { formatCalendarDate, computeNights } from "../reservations/reservation.service.js";
import type { GuestListQuery } from "./guest.schema.js";
import type {
    GuestDetail,
    GuestListItem,
    GuestListResult,
    GuestReservationHistoryItem,
} from "./guest.types.js";

const RECENT_RESERVATIONS_LIMIT = 10;

const WITH_ROOM = {
    room: {
        select: { roomNumber: true, roomType: { select: { id: true, name: true } } },
    },
};

type ReservationWithRoom = Prisma.ReservationGetPayload<{ include: typeof WITH_ROOM }>;

function toHistoryItem(reservation: ReservationWithRoom): GuestReservationHistoryItem {
    const nights = computeNights(reservation.checkInDate, reservation.checkOutDate);
    return {
        id: reservation.id,
        roomNumber: reservation.room.roomNumber,
        roomType: reservation.room.roomType,
        checkInDate: formatCalendarDate(reservation.checkInDate),
        checkOutDate: formatCalendarDate(reservation.checkOutDate),
        status: reservation.status,
        totalAmount: reservation.nightlyRate.times(nights).toString(),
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
            orderBy: { name: "asc" },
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

export async function getGuest(organizationId: string, id: string): Promise<GuestDetail> {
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

    const recent = await prisma.reservation.findMany({
        where: { guestId: guest.id, organizationId },
        include: WITH_ROOM,
        orderBy: { checkInDate: "desc" },
        take: RECENT_RESERVATIONS_LIMIT,
    });

    return {
        guest: { id: guest.id, name: guest.name, phone: guest.phone, email: guest.email },
        summary: {
            reservationCount: allStays.length,
            totalNights,
            lastReservationDate: lastCheckIn ? formatCalendarDate(lastCheckIn) : null,
        },
        reservations: recent.map(toHistoryItem),
    };
}
