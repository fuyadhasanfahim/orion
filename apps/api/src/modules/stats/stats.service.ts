import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import { businessDayStart, calendarDate, todayBusinessDate } from "../../lib/business-date.js";
import { listInvoices, listInvoicesPage, listOpenFolios, listOpenFoliosPage } from "../billing/billing.service.js";
import { listCompanies } from "../companies/company.service.js";

// Headline numbers for the stat cards at the top of each page. Counts are
// ints; money is a decimal string, same as the billing API.

export interface FrontDeskStats {
    // Same definitions as the Overview lists (getTodayBoard): arrivals not yet
    // checked in, and in-house guests due out today or already overdue.
    arrivalsToday: number;
    departuresToday: number;
    overdueDepartures: number;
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
    const [
        arrivalsToday,
        departuresToday,
        overdueDepartures,
        inHouse,
        upcoming,
        roomStatus,
        roomsInMaintenance,
    ] = await Promise.all([
        prisma.reservation.count({
            where: { ...where, checkInDate: today, status: { in: ["PENDING", "CONFIRMED"] } },
        }),
        prisma.reservation.count({
            where: { ...where, checkOutDate: { lte: today }, status: "CHECKED_IN" },
        }),
        prisma.reservation.count({
            where: { ...where, checkOutDate: { lt: today }, status: "CHECKED_IN" },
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
        overdueDepartures,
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

// Only money owed to the hotel. An overpayment on one account cannot reduce another account's balance.
function owing(rows: { balance: string }[]) {
    return rows.reduce((sum, { balance }) => sum.plus(Prisma.Decimal.max(balance, 0)), new Prisma.Decimal(0));
}

async function allOwing(organizationId: string, list: typeof listOpenFoliosPage | typeof listInvoicesPage) {
    let total = new Prisma.Decimal(0);
    for (let page = 1; ; page++) {
        const { rows, pagination } = await list(organizationId, { page, pageSize: 200 });
        // The pagination helper clamps to the last page if records were removed during the scan.
        if (pagination && pagination.page < page) break;
        total = total.plus(owing(rows));
        if (!pagination || page >= pagination.totalPages) break;
    }
    return total;
}

export async function getAccountingReceivables(organizationId: string) {
    const [folios, invoices, companies] = await Promise.all([
        allOwing(organizationId, listOpenFoliosPage), allOwing(organizationId, listInvoicesPage), listCompanies(organizationId),
    ]);
    return { guestOutstanding: folios.plus(invoices), companyOutstanding: owing(companies) };
}

export async function getBillingStats(organizationId: string): Promise<BillingStats> {
    const monthStart = businessDayStart(`${todayBusinessDate().slice(0, 7)}-01`);
    const [folios, invoices, payments, companyPaid, companies, invoicesThisMonth] =
        await Promise.all([
            listOpenFolios(organizationId),
            listInvoices(organizationId),
            // A city-ledger transfer isn't money collected — the company pays later.
            prisma.payment.groupBy({
                by: ["type"],
                where: {
                    organizationId,
                    voidedAt: null,
                    method: { not: "CITY_LEDGER" },
                    receivedAt: { gte: monthStart },
                },
                _sum: { amount: true },
            }),
            prisma.companyPayment.aggregate({
                where: { organizationId, voidedAt: null, receivedAt: { gte: monthStart } },
                _sum: { amount: true },
            }),
            listCompanies(organizationId),
            prisma.invoice.count({
                where: { organizationId, voidedAt: null, issuedAt: { gte: monthStart } },
            }),
        ]);
    const sumOf = (type: string) =>
        payments.find((p) => p.type === type)?._sum.amount ?? new Prisma.Decimal(0);
    return {
        openFolios: folios.length,
        outstanding: owing([...folios, ...invoices, ...companies]).toFixed(2),
        collectedThisMonth: sumOf("PAYMENT")
            .minus(sumOf("REFUND"))
            .plus(companyPaid._sum.amount ?? 0)
            .toFixed(2),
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

export interface TodayStay {
    reservationId: string;
    guestName: string;
    guestPhone: string;
    roomNumber: string;
    roomType: string;
    roomStatus: string;
    status: string;
    checkInDate: string;
    checkOutDate: string;
    // Departure date already passed but the guest is still checked in.
    overdue: boolean;
    // No ID document on the guest profile yet — collect it at check-in.
    missingId: boolean;
}

// The front desk's two lists for today: who's arriving (not yet checked in)
// and who's due out (checked in, departing today or overdue).
export async function getTodayBoard(
    organizationId: string,
): Promise<{ arrivals: TodayStay[]; departures: TodayStay[] }> {
    const todayStr = todayBusinessDate();
    const today = calendarDate(todayStr);
    const select = {
        id: true,
        guestName: true,
        guestPhone: true,
        status: true,
        checkInDate: true,
        checkOutDate: true,
        room: { select: { roomNumber: true, status: true, roomType: { select: { name: true } } } },
        guest: { select: { idNumber: true } },
    } as const;
    const [arrivals, departures] = await Promise.all([
        prisma.reservation.findMany({
            where: { organizationId, checkInDate: today, status: { in: ["PENDING", "CONFIRMED"] } },
            select,
            orderBy: { room: { roomNumber: "asc" } },
            take: 100,
        }),
        prisma.reservation.findMany({
            where: { organizationId, status: "CHECKED_IN", checkOutDate: { lte: today } },
            select,
            orderBy: { checkOutDate: "asc" },
            take: 100,
        }),
    ]);
    const toItem = (r: (typeof arrivals)[number]): TodayStay => {
        const checkOut = r.checkOutDate.toISOString().slice(0, 10);
        return {
            reservationId: r.id,
            guestName: r.guestName,
            guestPhone: r.guestPhone,
            roomNumber: r.room.roomNumber,
            roomType: r.room.roomType.name,
            roomStatus: r.room.status,
            status: r.status,
            checkInDate: r.checkInDate.toISOString().slice(0, 10),
            checkOutDate: checkOut,
            overdue: r.status === "CHECKED_IN" && checkOut < todayStr,
            missingId: !r.guest.idNumber,
        };
    };
    return { arrivals: arrivals.map(toItem), departures: departures.map(toItem) };
}
