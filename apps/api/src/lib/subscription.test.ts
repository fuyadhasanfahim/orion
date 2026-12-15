import { test } from "node:test";
import assert from "node:assert/strict";
import { allowsRequest, effectiveStatus, subscriptionState } from "./subscription.js";

const now = new Date("2026-10-10T12:00:00Z");
const rules = { graceDays: 3, reminderDays: 3 };
const day = (offset: number) => new Date(now.getTime() + offset * 86_400_000);
const state = (status: "TRIALING" | "ACTIVE" | "PAST_DUE" | "CANCELLED", end: Date | null) =>
    subscriptionState({ plan: "STARTER", subscriptionStatus: status, currentPeriodEnd: end }, rules, now);

test("a lapsed trial or paid period reads as past due", () => {
    assert.equal(effectiveStatus("ACTIVE", day(-1), now), "PAST_DUE");
    assert.equal(effectiveStatus("TRIALING", day(-30), now), "PAST_DUE");
    assert.equal(effectiveStatus("ACTIVE", day(20), now), "ACTIVE");
    assert.equal(effectiveStatus("TRIALING", null, now), "TRIALING");
    assert.equal(effectiveStatus("CANCELLED", day(-999), now), "CANCELLED");
});

test("full access through the period, flagged in its last reminderDays", () => {
    assert.deepEqual(
        [state("TRIALING", day(10)).phase, state("TRIALING", day(10)).access],
        ["trial", "full"],
    );
    assert.equal(state("ACTIVE", day(10)).phase, "active");
    assert.equal(state("ACTIVE", day(3)).phase, "ending_soon");
    assert.equal(state("ACTIVE", day(0.5)).daysLeft, 1);
    assert.equal(state("ACTIVE", null).access, "full");
});

test("grace keeps full access, then the hotel goes read-only", () => {
    const grace = state("ACTIVE", day(-2));
    assert.equal(grace.phase, "grace");
    assert.equal(grace.access, "full");
    assert.equal(grace.status, "PAST_DUE");
    assert.equal(grace.graceEndsAt, day(1).toISOString());

    const expired = state("ACTIVE", day(-3.5));
    assert.equal(expired.phase, "expired");
    assert.equal(expired.access, "read_only");
});

test("cancelled hotels are locked whatever the date", () => {
    assert.equal(state("CANCELLED", day(30)).access, "locked");
});

test("read-only allows reads only; locked allows nothing", () => {
    assert.equal(allowsRequest("full", "POST"), true);
    assert.equal(allowsRequest("read_only", "GET"), true);
    assert.equal(allowsRequest("read_only", "PATCH"), false);
    assert.equal(allowsRequest("locked", "GET"), false);
});
