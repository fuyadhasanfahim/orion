// Runnable self-check for Reports: occupancy / ADR / RevPAR math over a
// date range, payment and invoice bucketing by business day, breakdowns,
// range validation, and the activity log (write, filter, search, actors).
// Creates its own temporary user/organization and deletes them on exit.
// Run with:
//   pnpm check:reports
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Request } from "express";
import { prisma } from "../lib/prisma.js";
import { logActivity } from "../lib/activity.js";
import {
    createReservation,
    confirmReservation,
    cancelReservation,
} from "../modules/reservations/reservation.service.js";
import { postCharge, recordPayment } from "../modules/billing/billing.service.js";
import {
    getReportSummary,
    listActivity,
    listActivityActors,
} from "../modules/reports/reports.service.js";
import { reportRangeSchema } from "../modules/reports/reports.schema.js";

async function main() {
    const suffix = Date.now().toString(36);
    const user = await prisma.user.create({
        data: { id: randomUUID(), name: "Report Clerk", email: `reports-${suffix}@example.test` },
    });
    const org = await prisma.organization.create({
        data: {
            name: `E2E Reports ${suffix}`,
            slug: `e2e-reports-${suffix}`,
            city: "Dhaka",
            address: "x",
        },
    });

    try {
        const type = await prisma.roomType.create({
            data: { organizationId: org.id, name: "Deluxe", capacity: 2, basePrice: "5000" },
        });
        const [r1, r2] = await Promise.all(
            ["201", "202"].map((roomNumber) =>
                prisma.room.create({
                    data: { organizationId: org.id, roomTypeId: type.id, roomNumber, floor: 2 },
                }),
            ),
        );
        // Range 2020-07-01 .. 2020-07-04 (4 days × 2 rooms = 8 room-nights).
        // Stay A: 06-30 → 07-03 = 2 nights inside the range (07-01, 07-02).
        const a = await createReservation(org.id, {
            roomId: r1!.id,
            guestName: "Guest A",
            guestPhone: "+8801730000001",
            checkInDate: "2020-06-30",
            checkOutDate: "2020-07-03",
        });
        await confirmReservation(org.id, a.id);
        // Stay B: 07-04 → 07-06 = 1 night inside (07-04).
        const b = await createReservation(org.id, {
            roomId: r2!.id,
            guestName: "Guest B",
            guestPhone: "+8801730000002",
            checkInDate: "2020-07-04",
            checkOutDate: "2020-07-06",
        });
        await confirmReservation(org.id, b.id);
        // Cancelled and pending stays sell nothing.
        const c = await createReservation(org.id, {
            roomId: r2!.id,
            guestName: "Guest C",
            guestPhone: "+8801730000003",
            checkInDate: "2020-07-01",
            checkOutDate: "2020-07-03",
        });
        await cancelReservation(org.id, c.id);
        await postCharge(org.id, a.id, user.id, {
            category: "LAUNDRY",
            description: "Laundry",
            quantity: 2,
            unitPrice: "150",
            serviceDate: "2020-07-02",
        });
        await recordPayment(org.id, a.id, user.id, {
            type: "PAYMENT",
            method: "BKASH",
            amount: "4000",
        });
        await recordPayment(org.id, a.id, user.id, {
            type: "REFUND",
            method: "CASH",
            amount: "500",
        });
        // Pin payment timestamps inside the range (Dhaka business days).
        await prisma.payment.updateMany({
            where: { reservationId: a.id, type: "PAYMENT" },
            data: { receivedAt: new Date("2020-07-01T20:00:00+06:00") },
        });
        await prisma.payment.updateMany({
            where: { reservationId: a.id, type: "REFUND" },
            data: { receivedAt: new Date("2020-07-02T00:30:00+06:00") }, // still 07-01 in UTC
        });

        const report = await getReportSummary(org.id, { from: "2020-07-01", to: "2020-07-04" });
        const k = report.kpis;
        assert.equal(report.range.days, 4);
        assert.equal(k.availableRoomNights, 8);
        assert.equal(k.roomNightsSold, 3);
        assert.equal(k.occupancyPercent, 37.5);
        assert.equal(k.roomRevenue, "15000.00");
        assert.equal(k.adr, "5000.00");
        assert.equal(k.revpar, "1875.00");
        assert.equal(k.avgLengthOfStay, 2.5, "(3 + 2) / 2 stays");
        console.log("✓ occupancy, ADR and RevPAR count only sold nights inside the range");

        assert.equal(k.collected, "3500.00", "payments minus refunds");
        assert.equal(k.refunded, "500.00");
        const day = (d: string) => report.daily.find((p) => p.date === d)!;
        assert.equal(day("2020-07-01").collected, "4000.00");
        assert.equal(
            day("2020-07-02").collected,
            "-500.00",
            "bucketed by Dhaka business day, not UTC",
        );
        assert.deepEqual(
            report.daily.map((p) => p.occupied),
            [1, 1, 0, 1],
        );
        assert.deepEqual(report.paymentMethods, [{ method: "BKASH", amount: "4000.00", count: 1 }]);
        assert.deepEqual(report.chargeCategories, [
            { category: "LAUNDRY", amount: "300.00", count: 1 },
        ]);
        assert.deepEqual(report.byRoomType, [{ name: "Deluxe", nights: 3, revenue: "15000.00" }]);
        console.log("✓ daily series and breakdowns bucket by business day");

        assert.equal(
            reportRangeSchema.safeParse({ from: "2020-07-05", to: "2020-07-01" }).success,
            false,
        );
        assert.equal(
            reportRangeSchema.safeParse({ from: "2019-01-01", to: "2020-07-01" }).success,
            false,
        );
        console.log("✓ range validation (order, max one year)");

        // --- Activity log ---
        const req = {
            tenant: { organizationId: org.id, access: { mode: "TENANT", role: "OWNER" } },
            session: { userId: user.id, userName: user.name },
        } as unknown as Request;
        await logActivity(req, {
            action: "reservation.checked_in",
            category: "reservation",
            entityId: a.id,
            summary: "Checked in Guest A to room 201",
        });
        await logActivity(req, {
            action: "billing.payment_recorded",
            category: "billing",
            summary: "Received ৳4,000.00 via bkash — Guest A (room 201)",
        });
        const all = await listActivity(org.id, { page: 1, pageSize: 25 });
        assert.equal(all.pagination.total, 2);
        assert.equal(all.data[0]!.action, "billing.payment_recorded", "newest first");
        const billing = await listActivity(org.id, { page: 1, pageSize: 25, category: "billing" });
        assert.equal(billing.data.length, 1);
        const search = await listActivity(org.id, {
            page: 1,
            pageSize: 25,
            search: "checked in guest a",
        });
        assert.equal(search.data.length, 1, "case-insensitive search on the summary");
        assert.deepEqual(await listActivityActors(org.id), [{ id: user.id, name: "Report Clerk" }]);
        console.log("✓ activity log: write, newest-first, category filter, search, actors");

        console.log("\nAll reports checks passed.");
    } finally {
        await prisma.activityLog.deleteMany({ where: { organizationId: org.id } });
        await prisma.payment.deleteMany({ where: { organizationId: org.id } });
        await prisma.folioCharge.deleteMany({ where: { organizationId: org.id } });
        await prisma.reservation.deleteMany({ where: { organizationId: org.id } });
        await prisma.organization.delete({ where: { id: org.id } });
        await prisma.user.delete({ where: { id: user.id } });
    }
}

main()
    .catch((err) => {
        console.error(err);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
