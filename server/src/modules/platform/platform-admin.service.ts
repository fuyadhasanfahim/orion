import { Prisma } from "../../generated/prisma/client.js";
import type { SubscriptionPlan, SubscriptionStatus } from "../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../core/errors.js";
import { businessDayStart, todayBusinessDate } from "../../lib/business-date.js";
import type {
    PlatformActivityQuery,
    RecordSubscriptionPaymentInput,
    UpdateSubscriptionInput,
    UserListQuery,
} from "./platform.schema.js";

// Super Admin views across every hotel: users, subscriptions, what hotels
// pay Orion, and the platform-wide activity log.

const money = (d: Prisma.Decimal) => d.toFixed(2);

// ─── Users ──────────────────────────────────────────────────────────────────

export async function listUsers(query: UserListQuery) {
    const where: Prisma.UserWhereInput = query.search
        ? {
              OR: [
                  { name: { contains: query.search, mode: "insensitive" } },
                  { email: { contains: query.search, mode: "insensitive" } },
              ],
          }
        : {};
    const [total, users] = await Promise.all([
        prisma.user.count({ where }),
        prisma.user.findMany({
            where,
            orderBy: { createdAt: "desc" },
            skip: (query.page - 1) * query.pageSize,
            take: query.pageSize,
            include: {
                memberships: {
                    select: { role: true, organization: { select: { id: true, name: true } } },
                    orderBy: { createdAt: "asc" },
                },
            },
        }),
    ]);
    return {
        data: users.map((u) => ({
            id: u.id,
            name: u.name,
            email: u.email,
            emailVerified: u.emailVerified,
            platformRole: u.platformRole,
            createdAt: u.createdAt.toISOString(),
            hotels: u.memberships.map((m) => ({ ...m.organization, role: m.role })),
        })),
        pagination: {
            page: query.page,
            pageSize: query.pageSize,
            total,
            totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
        },
    };
}

// ─── Subscriptions ──────────────────────────────────────────────────────────

/** A lapsed paid/trial period reads as PAST_DUE; cancelled stays cancelled. */
export function effectiveStatus(
    status: SubscriptionStatus,
    currentPeriodEnd: Date | null,
    now: Date = new Date(),
): SubscriptionStatus {
    if (status === "CANCELLED") return status;
    if (currentPeriodEnd && currentPeriodEnd < now) return "PAST_DUE";
    return status;
}

export interface SubscriptionItem {
    organizationId: string;
    name: string;
    city: string;
    owner: { name: string; email: string } | null;
    plan: SubscriptionPlan;
    status: SubscriptionStatus;
    monthlyFee: string;
    currentPeriodEnd: string | null;
    rooms: number;
    lastPaymentAt: string | null;
}

export async function listSubscriptions(): Promise<SubscriptionItem[]> {
    const orgs = await prisma.organization.findMany({
        orderBy: { name: "asc" },
        include: {
            memberships: {
                where: { role: "OWNER" },
                take: 1,
                select: { user: { select: { name: true, email: true } } },
            },
            subscriptionPayments: {
                orderBy: { paidAt: "desc" },
                take: 1,
                select: { paidAt: true },
            },
            _count: { select: { rooms: true } },
        },
    });
    return orgs.map((o) => ({
        organizationId: o.id,
        name: o.name,
        city: o.city,
        owner: o.memberships[0]?.user ?? null,
        plan: o.plan,
        status: effectiveStatus(o.subscriptionStatus, o.currentPeriodEnd),
        monthlyFee: money(o.monthlyFee),
        currentPeriodEnd: o.currentPeriodEnd?.toISOString() ?? null,
        rooms: o._count.rooms,
        lastPaymentAt: o.subscriptionPayments[0]?.paidAt.toISOString() ?? null,
    }));
}

async function logForHotel(
    organizationId: string,
    admin: { id: string; name: string },
    action: string,
    summary: string,
) {
    await prisma.activityLog.create({
        data: {
            organizationId,
            actorId: admin.id,
            actorName: `${admin.name} (Orion)`,
            action,
            category: "settings",
            entityId: organizationId,
            summary,
        },
    });
}

export async function updateSubscription(
    organizationId: string,
    admin: { id: string; name: string },
    input: UpdateSubscriptionInput,
): Promise<void> {
    const org = await prisma.organization.findUnique({ where: { id: organizationId } });
    if (!org) throw new AppError(404, "Organization not found");
    const { currentPeriodEnd, ...rest } = input;
    await prisma.organization.update({
        where: { id: organizationId },
        data: {
            ...rest,
            ...(currentPeriodEnd !== undefined
                ? { currentPeriodEnd: currentPeriodEnd ? businessDayStart(currentPeriodEnd) : null }
                : {}),
        },
    });
    await logForHotel(
        organizationId,
        admin,
        "subscription.updated",
        `Subscription updated: ${Object.keys(input).join(", ")}`,
    );
}

function addMonths(date: Date, months: number): Date {
    const next = new Date(date);
    next.setUTCMonth(next.getUTCMonth() + months);
    return next;
}

/**
 * Records a hotel's payment and extends its subscription by `months`, from
 * the current period end — or from now, if that already lapsed.
 */
export async function recordSubscriptionPayment(
    organizationId: string,
    admin: { id: string; name: string },
    input: RecordSubscriptionPaymentInput,
): Promise<{ periodEnd: string }> {
    const periodEnd = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM organization WHERE id = ${organizationId} FOR UPDATE`;
        const org = await tx.organization.findUnique({ where: { id: organizationId } });
        if (!org) throw new AppError(404, "Organization not found");
        const now = new Date();
        const periodStart =
            org.currentPeriodEnd && org.currentPeriodEnd > now ? org.currentPeriodEnd : now;
        const periodEnd = addMonths(periodStart, input.months);
        await tx.subscriptionPayment.create({
            data: {
                organizationId,
                amount: input.amount,
                method: input.method,
                reference: input.reference || null,
                note: input.note || null,
                months: input.months,
                periodStart,
                periodEnd,
                recordedById: admin.id,
            },
        });
        await tx.organization.update({
            where: { id: organizationId },
            data: {
                currentPeriodEnd: periodEnd,
                subscriptionStatus: "ACTIVE",
                ...(org.plan === "TRIAL" ? { plan: "STARTER" } : {}),
            },
        });
        return periodEnd;
    });
    await logForHotel(
        organizationId,
        admin,
        "subscription.payment",
        `Orion subscription paid: ৳${Number(input.amount).toLocaleString("en-US")} for ${input.months} month${input.months === 1 ? "" : "s"}`,
    );
    return { periodEnd: periodEnd.toISOString() };
}

export async function getPlatformBilling() {
    const monthStart = businessDayStart(`${todayBusinessDate().slice(0, 7)}-01`);
    const [payments, thisMonth, orgs] = await Promise.all([
        prisma.subscriptionPayment.findMany({
            orderBy: { paidAt: "desc" },
            take: 200,
            include: {
                organization: { select: { id: true, name: true } },
                recordedBy: { select: { name: true } },
            },
        }),
        prisma.subscriptionPayment.aggregate({
            where: { paidAt: { gte: monthStart } },
            _sum: { amount: true },
        }),
        prisma.organization.findMany({
            select: { monthlyFee: true, subscriptionStatus: true, currentPeriodEnd: true },
        }),
    ]);
    const status = orgs.map((o) => ({
        ...o,
        status: effectiveStatus(o.subscriptionStatus, o.currentPeriodEnd),
    }));
    const mrr = status
        .filter((o) => o.status === "ACTIVE")
        .reduce((sum, o) => sum.plus(o.monthlyFee), new Prisma.Decimal(0));
    return {
        summary: {
            collectedThisMonth: money(thisMonth._sum.amount ?? new Prisma.Decimal(0)),
            mrr: money(mrr),
            active: status.filter((o) => o.status === "ACTIVE").length,
            trialing: status.filter((o) => o.status === "TRIALING").length,
            pastDue: status.filter((o) => o.status === "PAST_DUE").length,
        },
        payments: payments.map((p) => ({
            id: p.id,
            organization: p.organization,
            amount: money(p.amount),
            method: p.method,
            reference: p.reference,
            months: p.months,
            periodStart: p.periodStart.toISOString(),
            periodEnd: p.periodEnd.toISOString(),
            note: p.note,
            recordedBy: p.recordedBy.name,
            paidAt: p.paidAt.toISOString(),
        })),
    };
}

// ─── Activity across hotels ─────────────────────────────────────────────────

export async function listPlatformActivity(query: PlatformActivityQuery) {
    const where: Prisma.ActivityLogWhereInput = {
        ...(query.organizationId ? { organizationId: query.organizationId } : {}),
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
            orderBy: { createdAt: "desc" },
            skip: (query.page - 1) * query.pageSize,
            take: query.pageSize,
            include: { organization: { select: { id: true, name: true } } },
        }),
    ]);
    return {
        data: rows.map((r) => ({
            id: r.id,
            organization: r.organization,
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
