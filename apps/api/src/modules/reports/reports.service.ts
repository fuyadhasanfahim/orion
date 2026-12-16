import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import {
    addBusinessDays,
    businessDayStart,
    calendarDate,
    todayBusinessDate,
} from "../../lib/business-date.js";
import { computeNights, formatCalendarDate } from "../reservations/reservation.service.js";
import type { ActivityQuery, ReportRange } from "./reports.schema.js";

// Money is a decimal string ("12500.00"), same as the billing API.
type Decimal = Prisma.Decimal;
const ZERO = new Prisma.Decimal(0);
const money = (d: Decimal) => d.toFixed(2);

// Stays that sold the room: confirmed or later, not cancelled / no-show.
const SOLD = ["CONFIRMED", "CHECKED_IN", "CHECKED_OUT"] as const;

export interface DailyPoint {
    date: string;
    occupied: number;
    occupancyPercent: number;
    roomRevenue: string;
    collected: string;
    invoiced: string;
}

export interface ReportSummary {
    range: { from: string; to: string; days: number };
    kpis: {
        totalRooms: number;
        availableRoomNights: number;
        roomNightsSold: number;
        occupancyPercent: number;
        roomRevenue: string;
        adr: string;
        revpar: string;
        avgLengthOfStay: number;
        collected: string;
        refunded: string;
        invoicedTotal: string;
        invoiceCount: number;
        bookings: number;
        cancellations: number;
        noShows: number;
    };
    daily: DailyPoint[];
    byRoomType: { name: string; nights: number; revenue: string }[];
    paymentMethods: { method: string; amount: string; count: number }[];
    chargeCategories: { category: string; amount: string; count: number }[];
}

function eachDay(from: string, to: string): string[] {
    const days: string[] = [];
    for (let d = from; d <= to; d = addBusinessDays(d, 1)) days.push(d);
    return days;
}

export async function getReportSummary(
    organizationId: string,
    { from, to }: ReportRange,
): Promise<ReportSummary> {
    const days = eachDay(from, to);
    const endExclusive = addBusinessDays(to, 1);
    const rangeStart = calendarDate(from);
    const rangeEnd = calendarDate(endExclusive);
    const instantStart = businessDayStart(from);
    const instantEnd = businessDayStart(endExclusive);

    const [totalRooms, stays, folioPayments, companyPayments, invoices, charges, bookings] =
        await Promise.all([
            prisma.room.count({ where: { organizationId } }),
            prisma.reservation.findMany({
                where: {
                    organizationId,
                    status: { in: [...SOLD] },
                    checkInDate: { lt: rangeEnd },
                    checkOutDate: { gt: rangeStart },
                },
                select: {
                    checkInDate: true,
                    checkOutDate: true,
                    nightlyRates: true,
                    room: { select: { roomType: { select: { name: true } } } },
                },
            }),
            prisma.payment.findMany({
                where: {
                    organizationId,
                    voidedAt: null,
                    receivedAt: { gte: instantStart, lt: instantEnd },
                },
                select: { amount: true, type: true, method: true, receivedAt: true },
            }),
            prisma.companyPayment.findMany({
                where: {
                    organizationId,
                    voidedAt: null,
                    receivedAt: { gte: instantStart, lt: instantEnd },
                },
                select: { amount: true, method: true, receivedAt: true },
            }),
            prisma.invoice.findMany({
                where: {
                    organizationId,
                    voidedAt: null,
                    issuedAt: { gte: instantStart, lt: instantEnd },
                },
                select: { total: true, issuedAt: true },
            }),
            prisma.folioCharge.groupBy({
                by: ["category"],
                where: {
                    organizationId,
                    voidedAt: null,
                    serviceDate: { gte: rangeStart, lt: rangeEnd },
                },
                _sum: { amount: true },
                _count: { _all: true },
            }),
            prisma.reservation.groupBy({
                by: ["status"],
                where: { organizationId, createdAt: { gte: instantStart, lt: instantEnd } },
                _count: { _all: true },
            }),
        ]);

    // Per-day buckets.
    const occupied = new Map(days.map((d) => [d, 0]));
    const roomRevenue = new Map(days.map((d) => [d, ZERO]));
    const collected = new Map(days.map((d) => [d, ZERO]));
    const invoiced = new Map(days.map((d) => [d, ZERO]));
    const byType = new Map<string, { nights: number; revenue: Decimal }>();
    let stayNights = 0;

    // Each sold night inside the range counts once, at that night's snapshot rate.
    for (const stay of stays) {
        stayNights += computeNights(stay.checkInDate, stay.checkOutDate);
        const typeName = stay.room.roomType.name;
        const bucket = byType.get(typeName) ?? { nights: 0, revenue: ZERO };
        const checkIn = formatCalendarDate(stay.checkInDate);
        stay.nightlyRates.forEach((rate, i) => {
            const d = addBusinessDays(checkIn, i);
            if (!occupied.has(d)) return;
            occupied.set(d, occupied.get(d)! + 1);
            roomRevenue.set(d, roomRevenue.get(d)!.plus(rate));
            bucket.nights += 1;
            bucket.revenue = bucket.revenue.plus(rate);
        });
        byType.set(typeName, bucket);
    }

    // Money that came in: folio payments (a city-ledger transfer isn't money
    // yet) and companies settling their accounts.
    const payments = [
        ...folioPayments.filter((p) => p.method !== "CITY_LEDGER"),
        ...companyPayments.map((p) => ({ ...p, type: "PAYMENT" as const })),
    ];
    const methods = new Map<string, { amount: Decimal; count: number }>();
    let refunded = ZERO;
    for (const p of payments) {
        const day = todayBusinessDate(p.receivedAt);
        const signed = p.type === "REFUND" ? p.amount.negated() : p.amount;
        collected.set(day, (collected.get(day) ?? ZERO).plus(signed));
        if (p.type === "REFUND") {
            refunded = refunded.plus(p.amount);
            continue;
        }
        const m = methods.get(p.method) ?? { amount: ZERO, count: 0 };
        methods.set(p.method, { amount: m.amount.plus(p.amount), count: m.count + 1 });
    }
    for (const inv of invoices) {
        const day = todayBusinessDate(inv.issuedAt);
        invoiced.set(day, (invoiced.get(day) ?? ZERO).plus(inv.total));
    }

    const sum = (m: Map<string, Decimal>) => [...m.values()].reduce((a, b) => a.plus(b), ZERO);
    const roomNightsSold = [...occupied.values()].reduce((a, b) => a + b, 0);
    const availableRoomNights = totalRooms * days.length;
    const totalRoomRevenue = sum(roomRevenue);
    const bookingCount = (status?: string) =>
        bookings
            .filter((b) => !status || b.status === status)
            .reduce((n, b) => n + b._count._all, 0);
    const pct = (n: number, d: number) => (d === 0 ? 0 : Math.round((n / d) * 1000) / 10);

    return {
        range: { from, to, days: days.length },
        kpis: {
            totalRooms,
            availableRoomNights,
            roomNightsSold,
            occupancyPercent: pct(roomNightsSold, availableRoomNights),
            roomRevenue: money(totalRoomRevenue),
            adr: money(roomNightsSold === 0 ? ZERO : totalRoomRevenue.dividedBy(roomNightsSold)),
            revpar: money(
                availableRoomNights === 0 ? ZERO : totalRoomRevenue.dividedBy(availableRoomNights),
            ),
            avgLengthOfStay:
                stays.length === 0 ? 0 : Math.round((stayNights / stays.length) * 10) / 10,
            collected: money(sum(collected)),
            refunded: money(refunded),
            invoicedTotal: money(sum(invoiced)),
            invoiceCount: invoices.length,
            bookings: bookingCount(),
            cancellations: bookingCount("CANCELLED"),
            noShows: bookingCount("NO_SHOW"),
        },
        daily: days.map((date) => ({
            date,
            occupied: occupied.get(date)!,
            occupancyPercent: pct(occupied.get(date)!, totalRooms),
            roomRevenue: money(roomRevenue.get(date)!),
            collected: money(collected.get(date)!),
            invoiced: money(invoiced.get(date)!),
        })),
        byRoomType: [...byType.entries()]
            .map(([name, v]) => ({ name, nights: v.nights, revenue: money(v.revenue) }))
            .filter((t) => t.nights > 0)
            .sort((a, b) => Number(b.revenue) - Number(a.revenue)),
        paymentMethods: [...methods.entries()]
            .map(([method, v]) => ({ method, amount: money(v.amount), count: v.count }))
            .sort((a, b) => Number(b.amount) - Number(a.amount)),
        chargeCategories: charges
            .map((c) => ({
                category: c.category,
                amount: money(c._sum.amount ?? ZERO),
                count: c._count._all,
            }))
            .sort((a, b) => Number(b.amount) - Number(a.amount)),
    };
}

export interface ActivityItem {
    id: string;
    actorId: string | null;
    actorName: string;
    action: string;
    category: string;
    summary: string;
    createdAt: string;
}

export async function listActivity(organizationId: string, query: ActivityQuery) {
    const where: Prisma.ActivityLogWhereInput = {
        organizationId,
        ...(query.category ? { category: query.category } : {}),
        ...(query.actorId ? { actorId: query.actorId } : {}),
        ...(query.search
            ? {
                  OR: [
                      { summary: { contains: query.search, mode: "insensitive" } },
                      { actorName: { contains: query.search, mode: "insensitive" } },
                  ],
              }
            : {}),
    };
    const [total, rows] = await Promise.all([
        prisma.activityLog.count({ where }),
        prisma.activityLog.findMany({
            where,
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            skip: (query.page - 1) * query.pageSize,
            take: query.pageSize,
        }),
    ]);
    return {
        data: rows.map((r): ActivityItem => ({
            id: r.id,
            actorId: r.actorId,
            actorName: r.actorName,
            action: r.action,
            category: r.category,
            summary: r.summary,
            createdAt: r.createdAt.toISOString(),
        })),
        pagination: {
            page: query.page,
            pageSize: query.pageSize,
            total,
            totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
        },
    };
}

// Who appears in the log — for the "staff member" filter.
export async function listActivityActors(organizationId: string) {
    const rows = await prisma.activityLog.findMany({
        where: { organizationId, actorId: { not: null } },
        distinct: ["actorId"],
        select: { actorId: true, actorName: true },
        orderBy: { actorId: "asc" },
    });
    return rows
        .map((r) => ({ id: r.actorId!, name: r.actorName }))
        .sort((a, b) => a.name.localeCompare(b.name));
}
