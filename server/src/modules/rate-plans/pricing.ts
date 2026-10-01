import { Prisma } from "../../generated/prisma/client.js";
import type { RateAdjustment, RatePlanKind } from "../../generated/prisma/enums.js";
import { addBusinessDays, calendarDate } from "../../lib/business-date.js";

// Pure pricing rules — no database. The reservation service loads the plans
// and snapshots the result onto Reservation.nightlyRates.

type Decimal = Prisma.Decimal;

export interface PricingPlan {
    id: string;
    name: string;
    kind: RatePlanKind;
    roomTypeId: string | null;
    // YYYY-MM-DD, inclusive; null = open-ended.
    startDate: string | null;
    endDate: string | null;
    weekdays: number[];
    adjustment: RateAdjustment;
    value: Decimal;
    active: boolean;
    createdAt: Date;
}

export interface PricedNight {
    date: string;
    rate: Decimal;
    plan: { id: string; name: string } | null;
}

// Lower wins. The plan picked on the booking outranks any automatic rule.
const AUTOMATIC_RANK: Partial<Record<RatePlanKind, number>> = { SEASONAL: 1, WEEKEND: 2 };

function matches(plan: PricingPlan, date: string, roomTypeId: string): boolean {
    if (!plan.active) return false;
    if (plan.roomTypeId && plan.roomTypeId !== roomTypeId) return false;
    if (plan.startDate && date < plan.startDate) return false;
    if (plan.endDate && date > plan.endDate) return false;
    if (plan.weekdays.length > 0 && !plan.weekdays.includes(calendarDate(date).getUTCDay())) {
        return false;
    }
    return true;
}

export function applyPlan(base: Decimal, plan: PricingPlan): Decimal {
    if (plan.adjustment === "FIXED") return plan.value;
    const rate = base
        .times(new Prisma.Decimal(100).plus(plan.value))
        .dividedBy(100)
        .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
    return Prisma.Decimal.max(rate, 0);
}

/** The rule that prices one night, or null for the base price. */
export function pickPlan(
    plans: readonly PricingPlan[],
    date: string,
    roomTypeId: string,
    selectedPlanId: string | null,
): PricingPlan | null {
    const selected = selectedPlanId ? plans.find((p) => p.id === selectedPlanId) : undefined;
    if (selected && matches(selected, date, roomTypeId)) return selected;
    const candidates = plans
        .filter((p) => AUTOMATIC_RANK[p.kind] !== undefined && matches(p, date, roomTypeId))
        .sort(
            (a, b) =>
                AUTOMATIC_RANK[a.kind]! - AUTOMATIC_RANK[b.kind]! ||
                // A plan for this room type beats an all-types one…
                Number(b.roomTypeId !== null) - Number(a.roomTypeId !== null) ||
                // …and the newest beats an older one.
                b.createdAt.getTime() - a.createdAt.getTime(),
        );
    return candidates[0] ?? null;
}

/**
 * Prices every night of [checkIn, checkOut). Nights already in `keep` (date
 * → snapshotted rate) keep their price — that's how an extended or shortened
 * stay leaves the nights already sold alone.
 */
export function priceStay(input: {
    base: Decimal;
    roomTypeId: string;
    checkIn: string;
    checkOut: string;
    plans: readonly PricingPlan[];
    selectedPlanId?: string | null;
    keep?: ReadonlyMap<string, Decimal>;
}): PricedNight[] {
    const nights: PricedNight[] = [];
    for (let date = input.checkIn; date < input.checkOut; date = addBusinessDays(date, 1)) {
        const kept = input.keep?.get(date);
        if (kept) {
            nights.push({ date, rate: kept, plan: null });
            continue;
        }
        const plan = pickPlan(input.plans, date, input.roomTypeId, input.selectedPlanId ?? null);
        nights.push({
            date,
            rate: plan ? applyPlan(input.base, plan) : input.base,
            plan: plan ? { id: plan.id, name: plan.name } : null,
        });
    }
    return nights;
}

/** date → rate for a stored stay, for `keep`. */
export function snapshotByDate(checkIn: string, rates: readonly Decimal[]): Map<string, Decimal> {
    return new Map(rates.map((rate, i) => [addBusinessDays(checkIn, i), rate]));
}
