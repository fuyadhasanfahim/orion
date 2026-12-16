import assert from "node:assert/strict";
import { test } from "node:test";
import { calendarDate } from "../../lib/business-date.js";
import { requiresCheckIn, summarizeAttendance } from "./check-in.service.js";

test("manual attendance overrides missed check-ins and an unfinished day does not count as absent", () => {
    const attendance = summarizeAttendance([
        { date: calendarDate("2026-12-03"), status: "LEAVE" },
        { date: calendarDate("2026-12-04"), status: "LATE" },
        { date: calendarDate("2026-12-08"), status: "PRESENT" },
    ], [
        { startDate: calendarDate("2026-12-02"), endDate: calendarDate("2026-12-05") },
        { startDate: calendarDate("2026-12-07"), endDate: null },
    ], "2026-12-01", "2027-01-01", "2026-12-08");

    assert.deepEqual(attendance, { PRESENT: 2, LATE: 1, ABSENT: 2, LEAVE: 1 });
});

test("required check-in is active only for linked active employees who have it enabled", () => {
    const employee = { id: "employee", membershipId: "membership", requireCheckIn: true, employmentStatus: "ACTIVE" };
    assert.equal(requiresCheckIn(employee), true);
    assert.equal(requiresCheckIn({ ...employee, membershipId: null }), false);
    assert.equal(requiresCheckIn({ ...employee, requireCheckIn: false }), false);
    assert.equal(requiresCheckIn({ ...employee, employmentStatus: "ON_LEAVE" }), false);
});
