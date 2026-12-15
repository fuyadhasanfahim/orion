import { test } from "node:test";
import assert from "node:assert/strict";
import { amountDue, billedMonths, exceedsLimit, planHasFeature } from "./plans.js";

test("a year up front is billed as ten months", () => {
    assert.equal(billedMonths(1), 1);
    assert.equal(billedMonths(6), 6);
    assert.equal(billedMonths(12), 10);
    assert.equal(billedMonths(24), 20);
    assert.equal(amountDue(1500, 12), 15000);
    assert.equal(amountDue(3500, 3), 10500);
});

test("limits: null is unlimited, otherwise the limit that's hit", () => {
    assert.equal(exceedsLimit(null, 10_000), null);
    assert.equal(exceedsLimit(15, 14), null);
    assert.equal(exceedsLimit(15, 15), 15);
    assert.equal(exceedsLimit(15, 10, 6), 15);
});

test("Starter has no rate plans or company accounts", () => {
    assert.equal(planHasFeature("STARTER", "ratePlans"), false);
    assert.equal(planHasFeature("PROFESSIONAL", "cityLedger"), true);
    assert.equal(planHasFeature("TRIAL", "ratePlans"), true);
});
