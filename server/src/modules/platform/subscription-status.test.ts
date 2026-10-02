import { test } from "node:test";
import assert from "node:assert/strict";
import { effectiveStatus } from "./platform-admin.service.js";

const now = new Date("2026-10-02T00:00:00Z");

test("a lapsed trial or paid period reads as past due", () => {
    assert.equal(effectiveStatus("ACTIVE", new Date("2026-10-01T00:00:00Z"), now), "PAST_DUE");
    assert.equal(effectiveStatus("TRIALING", new Date("2026-09-01T00:00:00Z"), now), "PAST_DUE");
});

test("current periods, open-ended ones and cancellations keep their status", () => {
    assert.equal(effectiveStatus("ACTIVE", new Date("2026-11-01T00:00:00Z"), now), "ACTIVE");
    assert.equal(effectiveStatus("TRIALING", null, now), "TRIALING");
    assert.equal(effectiveStatus("CANCELLED", new Date("2020-01-01T00:00:00Z"), now), "CANCELLED");
});
