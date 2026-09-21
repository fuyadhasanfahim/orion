// Runnable self-check for the reservation foundation: availability overlap
// rules, double-booking concurrency safety, rate snapshotting, status
// transitions, and tenant isolation. Creates its own temporary
// organization/room/reservation rows and deletes them all on exit — never
// leaves fixtures behind. Run with:
//   npm run check:reservations
import assert from "node:assert/strict";
import { prisma } from "../lib/prisma.js";
import {
    createReservation,
    getReservation,
    updateReservation,
    cancelReservation,
} from "../modules/reservations/reservation.service.js";
import { AppError } from "../core/errors.js";

async function main() {
    const suffix = Date.now().toString(36);
    const orgA = await prisma.organization.create({
        data: {
            name: `E2E Check Org A ${suffix}`,
            slug: `e2e-check-org-a-${suffix}`,
            city: "Dhaka",
            address: "Test address",
        },
    });
    const orgB = await prisma.organization.create({
        data: {
            name: `E2E Check Org B ${suffix}`,
            slug: `e2e-check-org-b-${suffix}`,
            city: "Dhaka",
            address: "Test address",
        },
    });

    try {
        const roomType = await prisma.roomType.create({
            data: { organizationId: orgA.id, name: "Deluxe", capacity: 2, basePrice: "6500" },
        });
        const room101 = await prisma.room.create({
            data: { organizationId: orgA.id, roomTypeId: roomType.id, roomNumber: "101", floor: 1 },
        });
        const room102 = await prisma.room.create({
            data: { organizationId: orgA.id, roomTypeId: roomType.id, roomNumber: "102", floor: 1 },
        });
        const roomTypeB = await prisma.roomType.create({
            data: { organizationId: orgB.id, name: "Standard", capacity: 2, basePrice: "3000" },
        });
        const roomB = await prisma.room.create({
            data: {
                organizationId: orgB.id,
                roomTypeId: roomTypeB.id,
                roomNumber: "201",
                floor: 2,
            },
        });

        function guest(name: string) {
            return {
                guestName: name,
                guestEmail: "guest@example.com",
                guestPhone: "+8801700000000",
            };
        }

        // --- Rate snapshot ---
        const first = await createReservation(orgA.id, {
            roomId: room101.id,
            ...guest("Rate Snapshot Guest"),
            checkInDate: "2026-10-05",
            checkOutDate: "2026-10-08",
        });
        assert.equal(first.nightlyRate, "6500");
        assert.equal(first.totalNights, 3);
        assert.equal(first.totalAmount, "19500");

        await prisma.roomType.update({ where: { id: roomType.id }, data: { basePrice: "7500" } });
        const firstAfterPriceChange = await getReservation(orgA.id, first.id);
        assert.equal(
            firstAfterPriceChange.nightlyRate,
            "6500",
            "existing reservation must keep its snapshot",
        );

        const second = await createReservation(orgA.id, {
            roomId: room102.id,
            ...guest("New Price Guest"),
            checkInDate: "2026-10-05",
            checkOutDate: "2026-10-08",
        });
        assert.equal(second.nightlyRate, "7500", "new reservation must use the current price");
        console.log("✓ rate snapshot");

        // --- Availability overlap edge cases (dedicated, otherwise-empty room) ---
        const edgeCaseRoom = await prisma.room.create({
            data: {
                organizationId: orgA.id,
                roomTypeId: roomType.id,
                roomNumber: "EDGE",
                floor: 9,
            },
        });
        await createReservation(orgA.id, {
            roomId: edgeCaseRoom.id,
            ...guest("Anchor Guest"),
            checkInDate: "2026-10-10",
            checkOutDate: "2026-10-15",
        });

        const allowedCases: [string, string][] = [
            ["2026-10-15", "2026-10-20"], // starts exactly on checkout — allowed
            ["2026-10-05", "2026-10-10"], // ends exactly on checkin — allowed
        ];
        for (const [checkInDate, checkOutDate] of allowedCases) {
            const r = await createReservation(orgA.id, {
                roomId: edgeCaseRoom.id,
                ...guest("Allowed Guest"),
                checkInDate,
                checkOutDate,
            });
            await cancelReservation(orgA.id, r.id); // clear it so it doesn't collide with the next case
        }

        const conflictCases: [string, string][] = [
            ["2026-10-10", "2026-10-15"], // exact match
            ["2026-10-11", "2026-10-14"], // fully inside
            ["2026-10-09", "2026-10-11"], // overlaps start
            ["2026-10-14", "2026-10-16"], // overlaps end
        ];
        for (const [checkInDate, checkOutDate] of conflictCases) {
            await assert.rejects(
                () =>
                    createReservation(orgA.id, {
                        roomId: edgeCaseRoom.id,
                        ...guest("Conflict Guest"),
                        checkInDate,
                        checkOutDate,
                    }),
                (err: unknown) => err instanceof AppError && err.statusCode === 409,
                `expected 409 for ${checkInDate} -> ${checkOutDate}`,
            );
        }

        // Same dates, a different room — must be allowed (no cross-room blocking).
        const room102Booking = await createReservation(orgA.id, {
            roomId: room102.id,
            ...guest("Different Room Guest"),
            checkInDate: "2026-10-10",
            checkOutDate: "2026-10-15",
        });
        assert.ok(room102Booking.id);
        console.log("✓ availability overlap edge cases");

        // --- Concurrency: two overlapping requests for the same free slot, only one wins ---
        const room102b = await prisma.room.create({
            data: { organizationId: orgA.id, roomTypeId: roomType.id, roomNumber: "103", floor: 1 },
        });
        const results = await Promise.allSettled([
            createReservation(orgA.id, {
                roomId: room102b.id,
                ...guest("Racer A"),
                checkInDate: "2026-11-01",
                checkOutDate: "2026-11-03",
            }),
            createReservation(orgA.id, {
                roomId: room102b.id,
                ...guest("Racer B"),
                checkInDate: "2026-11-02",
                checkOutDate: "2026-11-04",
            }),
        ]);
        const fulfilled = results.filter((r) => r.status === "fulfilled");
        const rejected = results.filter((r) => r.status === "rejected");
        assert.equal(fulfilled.length, 1, "exactly one concurrent booking must succeed");
        assert.equal(rejected.length, 1, "exactly one concurrent booking must fail");
        console.log("✓ concurrency / double-booking protection");

        // --- Status transitions ---
        const pending = await createReservation(orgA.id, {
            roomId: room102b.id,
            ...guest("Status Guest"),
            checkInDate: "2026-12-01",
            checkOutDate: "2026-12-03",
        });
        const cancelled = await cancelReservation(orgA.id, pending.id);
        assert.equal(cancelled.status, "CANCELLED");
        await assert.rejects(
            () => cancelReservation(orgA.id, cancelled.id),
            (err: unknown) => err instanceof AppError && err.statusCode === 409,
            "CANCELLED -> CANCELLED must be rejected",
        );

        const confirmed = await createReservation(orgA.id, {
            roomId: room102b.id,
            ...guest("Confirm Guest"),
            checkInDate: "2027-01-01",
            checkOutDate: "2027-01-03",
        });
        await prisma.reservation.update({
            where: { id: confirmed.id },
            data: { status: "CONFIRMED" },
        });
        const cancelledFromConfirmed = await cancelReservation(orgA.id, confirmed.id);
        assert.equal(cancelledFromConfirmed.status, "CANCELLED");

        const checkedOut = await createReservation(orgA.id, {
            roomId: room102b.id,
            ...guest("Checked Out Guest"),
            checkInDate: "2027-02-01",
            checkOutDate: "2027-02-03",
        });
        await prisma.reservation.update({
            where: { id: checkedOut.id },
            data: { status: "CHECKED_OUT" },
        });
        await assert.rejects(
            () => cancelReservation(orgA.id, checkedOut.id),
            (err: unknown) => err instanceof AppError && err.statusCode === 409,
            "CHECKED_OUT -> CANCELLED must be rejected",
        );
        console.log("✓ status transitions");

        // --- Tenant isolation ---
        await assert.rejects(
            () => getReservation(orgB.id, first.id),
            (err: unknown) => err instanceof AppError && err.statusCode === 404,
            "org B must not be able to read org A's reservation",
        );
        await assert.rejects(
            () => updateReservation(orgB.id, first.id, { guestName: "Hijacked" }),
            (err: unknown) => err instanceof AppError && err.statusCode === 404,
            "org B must not be able to update org A's reservation",
        );
        await assert.rejects(
            () =>
                createReservation(orgB.id, {
                    roomId: room101.id, // belongs to org A
                    ...guest("Cross Tenant Guest"),
                    checkInDate: "2026-10-20",
                    checkOutDate: "2026-10-22",
                }),
            (err: unknown) => err instanceof AppError && err.statusCode === 404,
            "org B must not be able to book org A's room",
        );
        const orgBReservation = await createReservation(orgB.id, {
            roomId: roomB.id,
            ...guest("Org B Guest"),
            checkInDate: "2026-10-05",
            checkOutDate: "2026-10-08",
        });
        assert.ok(orgBReservation.id);
        console.log("✓ tenant isolation");

        console.log("\nAll reservation checks passed.");
    } finally {
        await prisma.reservation.deleteMany({
            where: { organizationId: { in: [orgA.id, orgB.id] } },
        });
        await prisma.room.deleteMany({ where: { organizationId: { in: [orgA.id, orgB.id] } } });
        await prisma.roomType.deleteMany({ where: { organizationId: { in: [orgA.id, orgB.id] } } });
        await prisma.organization.deleteMany({ where: { id: { in: [orgA.id, orgB.id] } } });
    }
}

main()
    .catch((err) => {
        console.error(err);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
