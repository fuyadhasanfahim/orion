import { test } from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "../../generated/prisma/client.js";
import { applyPlan, priceStay, snapshotByDate, type PricingPlan } from "./pricing.js";

const D = (v: string) => new Prisma.Decimal(v);
let seq = 0;
function plan(
    p: Partial<PricingPlan> & Pick<PricingPlan, "kind" | "adjustment" | "value">,
): PricingPlan {
    return {
        id: `p${++seq}`,
        name: `Plan ${seq}`,
        roomTypeId: null,
        startDate: null,
        endDate: null,
        weekdays: [],
        active: true,
        createdAt: new Date(2026, 0, seq),
        ...p,
    };
}
const rates = (nights: { rate: Prisma.Decimal }[]) => nights.map((n) => n.rate.toFixed(2));

test("percentages round half-up to the paisa and never go below zero", () => {
    assert.equal(
        applyPlan(
            D("3333"),
            plan({ kind: "WEEKEND", adjustment: "PERCENT", value: D("15") }),
        ).toFixed(2),
        "3832.95",
    );
    assert.equal(
        applyPlan(
            D("1000.01"),
            plan({ kind: "WEEKEND", adjustment: "PERCENT", value: D("-50") }),
        ).toFixed(2),
        "500.01",
    );
    assert.equal(
        applyPlan(
            D("1000"),
            plan({ kind: "WEEKEND", adjustment: "PERCENT", value: D("-100") }),
        ).toFixed(2),
        "0.00",
    );
    assert.equal(
        applyPlan(
            D("1000"),
            plan({ kind: "SEASONAL", adjustment: "FIXED", value: D("750") }),
        ).toFixed(2),
        "750.00",
    );
});

test("precedence: picked plan > season > weekend > base; room-type specific beats all types", () => {
    const weekend = plan({
        kind: "WEEKEND",
        weekdays: [5, 6],
        adjustment: "PERCENT",
        value: D("20"),
    });
    const season = plan({
        kind: "SEASONAL",
        startDate: "2030-01-05",
        endDate: "2030-01-06",
        adjustment: "FIXED",
        value: D("9000"),
    });
    const seasonForType = plan({ ...season, id: "typed", roomTypeId: "deluxe", value: D("9500") });
    const corporate = plan({ kind: "CORPORATE", adjustment: "PERCENT", value: D("-10") });
    const plans = [weekend, season, seasonForType, corporate];
    // Thu 3, Fri 4, Sat 5, Sun 6, Mon 7 Jan 2030.
    const stay = { base: D("5000"), checkIn: "2030-01-03", checkOut: "2030-01-08", plans };
    assert.deepEqual(rates(priceStay({ ...stay, roomTypeId: "std" })), [
        "5000.00",
        "6000.00",
        "9000.00",
        "9000.00",
        "5000.00",
    ]);
    assert.deepEqual(rates(priceStay({ ...stay, roomTypeId: "deluxe" })), [
        "5000.00",
        "6000.00",
        "9500.00",
        "9500.00",
        "5000.00",
    ]);
    assert.deepEqual(
        rates(priceStay({ ...stay, roomTypeId: "std", selectedPlanId: corporate.id })),
        ["4500.00", "4500.00", "4500.00", "4500.00", "4500.00"],
    );
});

test("corporate plans never apply unless picked; inactive plans never apply", () => {
    const corporate = plan({ kind: "CORPORATE", adjustment: "FIXED", value: D("1") });
    const off = plan({
        kind: "WEEKEND",
        weekdays: [],
        adjustment: "FIXED",
        value: D("2"),
        active: false,
    });
    const nights = priceStay({
        base: D("5000"),
        roomTypeId: "std",
        checkIn: "2030-01-03",
        checkOut: "2030-01-05",
        plans: [corporate, off],
    });
    assert.deepEqual(rates(nights), ["5000.00", "5000.00"]);
    assert.ok(nights.every((n) => n.plan === null));
});

test("kept nights keep their snapshot rate; only new nights are priced", () => {
    const keep = snapshotByDate("2030-01-03", [D("4000"), D("4100")]);
    const nights = priceStay({
        base: D("5000"),
        roomTypeId: "std",
        checkIn: "2030-01-02",
        checkOut: "2030-01-06",
        plans: [],
        keep,
    });
    assert.deepEqual(rates(nights), ["5000.00", "4000.00", "4100.00", "5000.00"]);
});
