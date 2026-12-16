import { listWindow, type ListPage } from "../../core/pagination.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import { calendarDate, todayBusinessDate } from "../../lib/business-date.js";
import { listOpenFolios } from "../billing/billing.service.js";

// End-of-day cash count. Everything received since the previous close is
// totalled by method (refunds subtracted, company-account transfers left out
// — no money changed hands); the cash total is what should be in the drawer.
// ponytail: one drawer per hotel; per-cashier shifts need a userId on the close.

type Db = Prisma.TransactionClient;
type Decimal = Prisma.Decimal;
const ZERO = new Prisma.Decimal(0);

export interface ShiftSummary {
    openedAt: string;
    totals: Record<string, string>;
    paymentCount: number;
    expectedCash: string;
    // Night-audit checklist: things to sort out before closing the day.
    checklist: {
        arrivalsNotCheckedIn: number;
        guestsDueOut: number;
        departedWithBalance: { count: number; amount: string };
        urgentTasks: number;
    };
}

export interface ShiftCloseItem {
    id: string;
    openedAt: string;
    closedAt: string;
    closedBy: string;
    totals: Record<string, string>;
    paymentCount: number;
    expectedCash: string;
    countedCash: string;
    difference: string;
    flagged: boolean;
    note: string | null;
}

async function shiftStart(db: Db, organizationId: string): Promise<Date> {
    const last = await db.shiftClose.findFirst({
        where: { organizationId },
        orderBy: { closedAt: "desc" },
        select: { closedAt: true },
    });
    if (last) return last.closedAt;
    const org = await db.organization.findUniqueOrThrow({
        where: { id: organizationId },
        select: { createdAt: true },
    });
    return org.createdAt;
}

async function takings(db: Db, organizationId: string, since: Date, until: Date) {
    const window = { gt: since, lte: until };
    const [payments, companyPayments] = await Promise.all([
        db.payment.findMany({
            where: {
                organizationId,
                voidedAt: null,
                method: { not: "CITY_LEDGER" },
                receivedAt: window,
            },
            select: { type: true, method: true, amount: true },
        }),
        db.companyPayment.findMany({
            where: { organizationId, voidedAt: null, receivedAt: window },
            select: { method: true, amount: true },
        }),
    ]);
    const byMethod = new Map<string, Decimal>();
    const add = (method: string, amount: Decimal) =>
        byMethod.set(method, (byMethod.get(method) ?? ZERO).plus(amount));
    for (const p of payments) add(p.method, p.type === "REFUND" ? p.amount.negated() : p.amount);
    for (const p of companyPayments) add(p.method, p.amount);
    return {
        totals: Object.fromEntries([...byMethod].map(([m, a]) => [m, a.toFixed(2)])),
        paymentCount: payments.length + companyPayments.length,
        expectedCash: byMethod.get("CASH") ?? ZERO,
    };
}

export async function getCurrentShift(organizationId: string): Promise<ShiftSummary> {
    const openedAt = await shiftStart(prisma, organizationId);
    const today = calendarDate(todayBusinessDate());
    const [money, arrivalsNotCheckedIn, guestsDueOut, folios, urgentTasks] = await Promise.all([
        takings(prisma, organizationId, openedAt, new Date()),
        prisma.reservation.count({
            where: { organizationId, checkInDate: today, status: { in: ["PENDING", "CONFIRMED"] } },
        }),
        prisma.reservation.count({
            where: { organizationId, status: "CHECKED_IN", checkOutDate: { lte: today } },
        }),
        listOpenFolios(organizationId),
        prisma.task.count({
            where: { organizationId, priority: "URGENT", status: { in: ["OPEN", "IN_PROGRESS"] } },
        }),
    ]);
    const owing = folios.filter((f) => f.status === "CHECKED_OUT" && Number(f.balance) > 0);
    return {
        openedAt: openedAt.toISOString(),
        totals: money.totals,
        paymentCount: money.paymentCount,
        expectedCash: money.expectedCash.toFixed(2),
        checklist: {
            arrivalsNotCheckedIn,
            guestsDueOut,
            departedWithBalance: {
                count: owing.length,
                amount: owing.reduce((sum, f) => sum.plus(f.balance), ZERO).toFixed(2),
            },
            urgentTasks,
        },
    };
}

/** Closes the shift: snapshots the takings and the counted cash. */
export async function closeShift(
    organizationId: string,
    userId: string,
    input: { countedCash: string; note?: string },
): Promise<ShiftCloseItem> {
    const id = await prisma.$transaction(async (tx) => {
        // Two clerks closing at once would both start from the same last close.
        await tx.$queryRaw`SELECT id FROM organization WHERE id = ${organizationId} FOR UPDATE`;
        const openedAt = await shiftStart(tx, organizationId);
        const closedAt = new Date();
        const money = await takings(tx, organizationId, openedAt, closedAt);
        const counted = new Prisma.Decimal(input.countedCash);
        const row = await tx.shiftClose.create({
            data: {
                organizationId,
                openedAt,
                closedAt,
                closedById: userId,
                totals: money.totals,
                paymentCount: money.paymentCount,
                expectedCash: money.expectedCash,
                countedCash: counted,
                difference: counted.minus(money.expectedCash),
                note: input.note || null,
            },
            select: { id: true },
        });
        return row.id;
    });
    return (await listShiftCloses(organizationId, id))[0]!;
}

export async function listShiftCloses(
    organizationId: string,
    id?: string,
): Promise<ShiftCloseItem[]> {
    return (await listShiftClosesPage(organizationId, id)).rows;
}

export async function listShiftClosesPage(organizationId: string, id: string | undefined, page?: ListPage) {
    const { cashVarianceThreshold } = await prisma.organization.findUniqueOrThrow({
        where: { id: organizationId },
        select: { cashVarianceThreshold: true },
    });
    const where = { organizationId, ...(id ? { id } : {}) };
    const { rows, pagination } = await listWindow(page, 60, (window) =>
        prisma.shiftClose.findMany({
            where,
            include: { closedBy: { select: { name: true } } },
            orderBy: [{ closedAt: "desc" }, { id: "desc" }],
            ...window,
        }), () => prisma.shiftClose.count({ where }));
    const items = rows.map((r) => ({
        id: r.id,
        openedAt: r.openedAt.toISOString(),
        closedAt: r.closedAt.toISOString(),
        closedBy: r.closedBy.name,
        totals: r.totals as Record<string, string>,
        paymentCount: r.paymentCount,
        expectedCash: r.expectedCash.toFixed(2),
        countedCash: r.countedCash.toFixed(2),
        difference: r.difference.toFixed(2),
        // Counted cash off by more than the hotel's threshold, either way.
        flagged: r.difference.abs().greaterThan(cashVarianceThreshold),
        note: r.note,
    }));
    return { rows: items, pagination };
}
