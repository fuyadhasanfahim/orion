import { test } from "node:test";
import assert from "node:assert/strict";
import { addBusinessDays, businessDayStart, todayBusinessDate } from "./business-date.js";

test("today is the Dhaka calendar day, not UTC's", () => {
    // 20:30 UTC on 1 Oct is 02:30 on 2 Oct in Dhaka (UTC+6).
    assert.equal(todayBusinessDate(new Date("2026-10-01T20:30:00Z")), "2026-10-02");
    assert.equal(todayBusinessDate(new Date("2026-10-01T17:59:59Z")), "2026-10-01");
});

test("adding days crosses months, years and leap days", () => {
    assert.equal(addBusinessDays("2026-01-31", 1), "2026-02-01");
    assert.equal(addBusinessDays("2028-02-28", 1), "2028-02-29");
    assert.equal(addBusinessDays("2026-12-31", 1), "2027-01-01");
    assert.equal(addBusinessDays("2026-03-01", -1), "2026-02-28");
});

test("a business day starts at Dhaka midnight", () => {
    assert.equal(businessDayStart("2026-10-02").toISOString(), "2026-10-01T18:00:00.000Z");
});
