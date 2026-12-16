import { listWindow, type ListPage } from "../../core/pagination.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../core/errors.js";
import { calendarDate } from "../../lib/business-date.js";
import { formatCalendarDate } from "../reservations/reservation.service.js";
import {
    checkPlan,
    type CreateRatePlanInput,
    type UpdateRatePlanInput,
} from "./rate-plan.schema.js";
import { priceStay, type PricedNight, type PricingPlan } from "./pricing.js";
import type { z } from "zod";

type Db = Prisma.TransactionClient;
type RatePlanRow = Prisma.RatePlanGetPayload<{ include: { roomType: { select: { name: true } } } }>;

export interface RatePlanItem {
    id: string;
    name: string;
    kind: PricingPlan["kind"];
    roomTypeId: string | null;
    roomTypeName: string | null;
    startDate: string | null;
    endDate: string | null;
    weekdays: number[];
    adjustment: PricingPlan["adjustment"];
    value: string;
    active: boolean;
}

function toPricingPlan(row: RatePlanRow | Prisma.RatePlanGetPayload<object>): PricingPlan {
    return {
        id: row.id,
        name: row.name,
        kind: row.kind,
        roomTypeId: row.roomTypeId,
        startDate: row.startDate ? formatCalendarDate(row.startDate) : null,
        endDate: row.endDate ? formatCalendarDate(row.endDate) : null,
        weekdays: row.weekdays,
        adjustment: row.adjustment,
        value: row.value,
        active: row.active,
        createdAt: row.createdAt,
    };
}

function toItem(row: RatePlanRow): RatePlanItem {
    const plan = toPricingPlan(row);
    return {
        id: plan.id,
        name: plan.name,
        kind: plan.kind,
        roomTypeId: plan.roomTypeId,
        roomTypeName: row.roomType?.name ?? null,
        startDate: plan.startDate,
        endDate: plan.endDate,
        weekdays: [...plan.weekdays].sort(),
        adjustment: plan.adjustment,
        value: plan.value.toFixed(2),
        active: plan.active,
    };
}

const INCLUDE = { roomType: { select: { name: true } } } as const;

function friendly(err: unknown, name?: string): unknown {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        return new AppError(409, `A rate plan named "${name}" already exists.`);
    }
    return err;
}

async function assertRoomType(organizationId: string, roomTypeId: string | null | undefined) {
    if (!roomTypeId) return;
    const found = await prisma.roomType.findFirst({ where: { id: roomTypeId, organizationId } });
    if (!found) throw new AppError(404, "Room type not found");
}

function toData(input: UpdateRatePlanInput): Prisma.RatePlanUncheckedUpdateInput {
    const { startDate, endDate, ...rest } = input;
    return {
        ...rest,
        ...(startDate !== undefined
            ? { startDate: startDate ? calendarDate(startDate) : null }
            : {}),
        ...(endDate !== undefined ? { endDate: endDate ? calendarDate(endDate) : null } : {}),
    };
}

export async function listRatePlans(organizationId: string): Promise<RatePlanItem[]> {
    return (await listRatePlansPage(organizationId)).rows;
}

export async function listRatePlansPage(organizationId: string, page?: ListPage) {
    const where = { organizationId };
    const { rows, pagination } = await listWindow(page, undefined, (window) =>
        prisma.ratePlan.findMany({
            where,
            include: INCLUDE,
            orderBy: [{ kind: "asc" }, { name: "asc" }],
            ...window,
        }), () => prisma.ratePlan.count({ where }));
    const items = rows.map(toItem);
    return { rows: items, pagination };
}

export async function createRatePlan(
    organizationId: string,
    input: CreateRatePlanInput,
): Promise<RatePlanItem> {
    await assertRoomType(organizationId, input.roomTypeId);
    try {
        const row = await prisma.ratePlan.create({
            data: { ...(toData(input) as Prisma.RatePlanUncheckedCreateInput), organizationId },
            include: INCLUDE,
        });
        return toItem(row);
    } catch (err) {
        throw friendly(err, input.name);
    }
}

export async function updateRatePlan(
    organizationId: string,
    id: string,
    input: UpdateRatePlanInput,
): Promise<RatePlanItem> {
    const existing = await prisma.ratePlan.findFirst({ where: { id, organizationId } });
    if (!existing) throw new AppError(404, "Rate plan not found");
    await assertRoomType(organizationId, input.roomTypeId);

    // The edit has to make sense together with what's already stored.
    const issues: string[] = [];
    checkPlan({ ...toPricingPlan(existing), value: existing.value.toFixed(2), ...input }, {
        addIssue: (issue: { message?: string }) =>
            issues.push(issue.message ?? "Invalid rate plan"),
    } as unknown as z.RefinementCtx);
    if (issues.length > 0) throw new AppError(422, issues[0]!);

    try {
        const row = await prisma.ratePlan.update({
            where: { id },
            data: toData(input),
            include: INCLUDE,
        });
        return toItem(row);
    } catch (err) {
        throw friendly(err, input.name);
    }
}

/** Bookings keep their snapshotted nightly rates; only the link is cleared. */
export async function deleteRatePlan(
    organizationId: string,
    id: string,
): Promise<{ name: string }> {
    const existing = await prisma.ratePlan.findFirst({ where: { id, organizationId } });
    if (!existing) throw new AppError(404, "Rate plan not found");
    await prisma.ratePlan.delete({ where: { id } });
    return { name: existing.name };
}

// ─── Pricing a stay ─────────────────────────────────────────────────────────

export async function loadPricingPlans(db: Db, organizationId: string): Promise<PricingPlan[]> {
    const rows = await db.ratePlan.findMany({ where: { organizationId, active: true } });
    return rows.map(toPricingPlan);
}

/** A plan picked on a booking must exist in this hotel and be active. */
export async function assertSelectablePlan(
    db: Db,
    organizationId: string,
    ratePlanId: string | null | undefined,
): Promise<void> {
    if (!ratePlanId) return;
    const plan = await db.ratePlan.findFirst({ where: { id: ratePlanId, organizationId } });
    if (!plan) throw new AppError(404, "Rate plan not found");
    if (!plan.active) throw new AppError(409, `The "${plan.name}" rate plan is turned off.`);
}

export async function priceNights(
    db: Db,
    organizationId: string,
    input: {
        roomTypeId: string;
        base: Prisma.Decimal;
        checkIn: string;
        checkOut: string;
        ratePlanId?: string | null;
        keep?: ReadonlyMap<string, Prisma.Decimal>;
    },
): Promise<PricedNight[]> {
    return priceStay({
        base: input.base,
        roomTypeId: input.roomTypeId,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        plans: await loadPricingPlans(db, organizationId),
        selectedPlanId: input.ratePlanId ?? null,
        keep: input.keep,
    });
}

export interface StayQuote {
    nights: { date: string; rate: string; plan: string | null }[];
    total: string;
}

/** What a booking would cost — shown in the reservation form before saving. */
export async function quoteStay(
    organizationId: string,
    query: { roomId: string; checkInDate: string; checkOutDate: string; ratePlanId?: string },
): Promise<StayQuote> {
    const room = await prisma.room.findFirst({
        where: { id: query.roomId, organizationId },
        select: { roomTypeId: true, roomType: { select: { basePrice: true } } },
    });
    if (!room) throw new AppError(404, "Room not found");
    await assertSelectablePlan(prisma, organizationId, query.ratePlanId);
    const nights = await priceNights(prisma, organizationId, {
        roomTypeId: room.roomTypeId,
        base: room.roomType.basePrice,
        checkIn: query.checkInDate,
        checkOut: query.checkOutDate,
        ratePlanId: query.ratePlanId,
    });
    const total = nights.reduce((sum, n) => sum.plus(n.rate), new Prisma.Decimal(0));
    return {
        nights: nights.map((n) => ({
            date: n.date,
            rate: n.rate.toFixed(2),
            plan: n.plan?.name ?? null,
        })),
        total: total.toFixed(2),
    };
}
