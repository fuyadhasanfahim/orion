import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import { businessDayStart, calendarDate, todayBusinessDate } from "../../lib/business-date.js";
import { listInvoices, listOpenFolios } from "../billing/billing.service.js";

// Headline numbers for the stat cards at the top of each page. Counts are
// ints; money is a decimal string, same as the billing API.

const ACTIVE_STAY = ["PENDING", "CONFIRMED", "CHECKED_IN"] as const;

export interface FrontDeskStats {
    arrivalsToday: number;
    departuresToday: number;
    inHouse: number;
    upcoming: number;
    totalRooms: number;
    occupancyPercent: number;
    roomsReady: number;
    roomsNeedCleaning: number;
    roomsOutOfService: number;
    roomsInMaintenance: number;
}

export async function getFrontDeskStats(organizationId: string): Promise<FrontDeskStats> {
    const today = calendarDate(todayBusinessDate());
    const where = { organizationId };
    const [arrivalsToday, departuresToday, inHouse, upcoming, roomStatus, roomsInMaintenance] =
        await Promise.all([
            prisma.reservation.count({
                where: { ...where, checkInDate: today, status: { in: [...ACTIVE_STAY] } },
            }),
            prisma.reservation.count({
                where: {
                    ...where,
                    checkOutDate: today,
                    status: { in: ["CHECKED_IN", "CHECKED_OUT"] },
                },
            }),
            prisma.reservation.count({ where: { ...where, status: "CHECKED_IN" } }),
            prisma.reservation.count({
                where: {
                    ...where,
                    checkInDate: { gt: today },
                    status: { in: ["PENDING", "CONFIRMED"] },
                },
            }),
            prisma.room.groupBy({ by: ["status"], where, _count: { _all: true } }),
            prisma.roomBlock.count({
                where: { ...where, startDate: { lte: today }, endDate: { gt: today } },
            }),
        ]);

    const byStatus = Object.fromEntries(roomStatus.map((g) => [g.status, g._count._all]));
    const count = (...statuses: string[]) => statuses.reduce((n, s) => n + (byStatus[s] ?? 0), 0);
    const totalRooms = count("CLEAN", "DIRTY", "CLEANING", "INSPECTED", "OUT_OF_SERVICE");

    return {
        arrivalsToday,
        departuresToday,
        inHouse,
        upcoming,
        totalRooms,
        occupancyPercent: totalRooms === 0 ? 0 : Math.round((inHouse / totalRooms) * 100),
        roomsReady: count("CLEAN", "INSPECTED"),
        roomsNeedCleaning: count("DIRTY", "CLEANING"),
        roomsOutOfService: count("OUT_OF_SERVICE"),
        roomsInMaintenance,
    };
}

export interface GuestStats {
    totalGuests: number;
    returningGuests: number;
    newThisMonth: number;
    inHouseGuests: number;
}

export async function getGuestStats(organizationId: string): Promise<GuestStats> {
    const monthStart = businessDayStart(`${todayBusinessDate().slice(0, 7)}-01`);
    const [totalGuests, returning, newThisMonth, inHouse] = await Promise.all([
        prisma.guest.count({ where: { organizationId } }),
        // Guests with more than one stay, counted in SQL rather than loading rows.
        prisma.$queryRaw<{ count: bigint }[]>`
            SELECT COUNT(*)::bigint AS count FROM (
                SELECT "guestId" FROM reservation
                WHERE "organizationId" = ${organizationId}
                GROUP BY "guestId" HAVING COUNT(*) > 1
            ) returning_guests`,
        prisma.guest.count({ where: { organizationId, createdAt: { gte: monthStart } } }),
        prisma.reservation.findMany({
            where: { organizationId, status: "CHECKED_IN" },
            distinct: ["guestId"],
            select: { guestId: true },
        }),
    ]);
    return {
        totalGuests,
        returningGuests: Number(returning[0]?.count ?? 0),
        newThisMonth,
        inHouseGuests: inHouse.length,
    };
}

export interface BillingStats {
    openFolios: number;
    outstanding: string;
    collectedThisMonth: string;
    invoicesThisMonth: number;
}

export async function getBillingStats(organizationId: string): Promise<BillingStats> {
    const monthStart = businessDayStart(`${todayBusinessDate().slice(0, 7)}-01`);
    const [folios, invoices, payments, invoicesThisMonth] = await Promise.all([
        listOpenFolios(organizationId),
        listInvoices(organizationId),
        prisma.payment.groupBy({
            by: ["type"],
            where: { organizationId, voidedAt: null, receivedAt: { gte: monthStart } },
            _sum: { amount: true },
        }),
        prisma.invoice.count({ where: { organizationId, issuedAt: { gte: monthStart } } }),
    ]);
    // Only money still owed to the hotel; overpayments don't offset it.
    const outstanding = [...folios, ...invoices]
        .map((x) => new Prisma.Decimal(x.balance))
        .filter((b) => b.greaterThan(0))
        .reduce((a, b) => a.plus(b), new Prisma.Decimal(0));
    const sumOf = (type: string) =>
        payments.find((p) => p.type === type)?._sum.amount ?? new Prisma.Decimal(0);
    return {
        openFolios: folios.length,
        outstanding: outstanding.toFixed(2),
        collectedThisMonth: sumOf("PAYMENT").minus(sumOf("REFUND")).toFixed(2),
        invoicesThisMonth,
    };
}

export interface StaffStats {
    totalStaff: number;
    managers: number;
    frontDesk: number;
    pendingInvitations: number;
}

export async function getStaffStats(organizationId: string): Promise<StaffStats> {
    const [byRole, pendingInvitations] = await Promise.all([
        prisma.organizationMembership.groupBy({
            by: ["role"],
            where: { organizationId },
            _count: { _all: true },
        }),
        prisma.invitation.count({
            where: { organizationId, status: "PENDING", expiresAt: { gt: new Date() } },
        }),
    ]);
    const count = (...roles: string[]) =>
        byRole.filter((g) => roles.includes(g.role)).reduce((n, g) => n + g._count._all, 0);
    return {
        totalStaff: count(
            "OWNER",
            "ADMIN",
            "MANAGER",
            "RECEPTIONIST",
            "HOUSEKEEPER",
            "ACCOUNTANT",
            "MAINTENANCE",
        ),
        managers: count("OWNER", "ADMIN", "MANAGER"),
        frontDesk: count("RECEPTIONIST"),
        pendingInvitations,
    };
}
