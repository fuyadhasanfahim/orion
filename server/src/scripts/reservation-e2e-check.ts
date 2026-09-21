// Runnable self-check for the reservation foundation: availability overlap
// rules, double-booking concurrency safety, rate snapshotting, status
// transitions, tenant isolation, and the Guest domain (find-or-create by
// phone, normalization, relinking on phone change). Creates its own
// temporary organization/room/guest/reservation rows and deletes them all
// on exit — never leaves fixtures behind. Run with:
//   npm run check:reservations
import assert from "node:assert/strict";
import { prisma } from "../lib/prisma.js";
import {
    createReservation,
    getReservation,
    updateReservation,
    cancelReservation,
    findGuestByPhone,
} from "../modules/reservations/reservation.service.js";
import {
    createReservationSchema,
    updateReservationSchema,
} from "../modules/reservations/reservation.schema.js";
import { normalizeBangladeshPhone } from "../lib/phone.js";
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

        // --- Phone normalization (direct) ---
        assert.equal(normalizeBangladeshPhone("01712345678"), "+8801712345678");
        assert.equal(normalizeBangladeshPhone("+8801712345678"), "+8801712345678");
        assert.equal(normalizeBangladeshPhone("8801712345678"), "+8801712345678");
        assert.equal(normalizeBangladeshPhone("017-1234-5678"), "+8801712345678");
        assert.equal(normalizeBangladeshPhone("012345"), null, "too short must be rejected");
        assert.equal(
            normalizeBangladeshPhone("02712345678"),
            null,
            "non-mobile prefix must be rejected",
        );
        console.log("✓ phone normalization");

        // --- Schema-level validation (missing phone / bad date / checkout <= checkin) ---
        const guestRoom = await prisma.room.create({
            data: {
                organizationId: orgA.id,
                roomTypeId: roomType.id,
                roomNumber: "GUEST",
                floor: 5,
            },
        });
        const withoutPhone = createReservationSchema.safeParse({
            roomId: guestRoom.id,
            guestName: "No Phone Guest",
            checkInDate: "2026-10-05",
            checkOutDate: "2026-10-08",
        });
        assert.equal(withoutPhone.success, false, "reservation without phone must be rejected");

        const withoutEmail = createReservationSchema.safeParse({
            roomId: guestRoom.id,
            guestName: "No Email Guest",
            guestPhone: "01711111111",
            checkInDate: "2026-10-05",
            checkOutDate: "2026-10-08",
        });
        assert.equal(withoutEmail.success, true, "reservation without email must be accepted");

        const badDate = createReservationSchema.safeParse({
            roomId: guestRoom.id,
            guestName: "Bad Date Guest",
            guestPhone: "01711111111",
            checkInDate: "2026-13-40",
            checkOutDate: "2026-10-08",
        });
        assert.equal(badDate.success, false, "invalid date must be rejected");

        const equalDates = createReservationSchema.safeParse({
            roomId: guestRoom.id,
            guestName: "Equal Dates Guest",
            guestPhone: "01711111111",
            checkInDate: "2026-10-05",
            checkOutDate: "2026-10-05",
        });
        assert.equal(equalDates.success, false, "checkout equal to checkin must be rejected");
        console.log("✓ schema validation (phone required, email optional, dates)");

        // Both helpers route through the zod schema the same way the real
        // controller does — the service itself trusts its input is already
        // normalized, so calling it directly (as most of this script does
        // for brevity) would silently skip phone normalization.
        function book(organizationId: string, input: unknown) {
            return createReservation(organizationId, createReservationSchema.parse(input));
        }
        function rebook(organizationId: string, id: string, input: unknown) {
            return updateReservation(organizationId, id, updateReservationSchema.parse(input));
        }

        // --- Guest find-or-create ---
        assert.equal(withoutEmail.success, true);
        if (withoutEmail.success) {
            const noEmailReservation = await createReservation(orgA.id, withoutEmail.data);
            assert.equal(noEmailReservation.guest.email, null);
        }

        const newPhoneReservation = await book(orgA.id, {
            roomId: guestRoom.id,
            guestName: "Returning Guest",
            guestEmail: "returning@example.com",
            guestPhone: "01722222222",
            checkInDate: "2026-11-05",
            checkOutDate: "2026-11-06",
        });
        assert.equal(
            newPhoneReservation.guest.phone,
            "+8801722222222",
            "guest phone must be normalized",
        );
        const guestCountAfterFirst = await prisma.guest.count({
            where: { organizationId: orgA.id, phone: "+8801722222222" },
        });
        assert.equal(
            guestCountAfterFirst,
            1,
            "first booking with a new phone must create exactly one Guest",
        );

        // Same phone, different formatting, different stay — must reuse the same Guest.
        const secondRoom = await prisma.room.create({
            data: {
                organizationId: orgA.id,
                roomTypeId: roomType.id,
                roomNumber: "GUEST2",
                floor: 5,
            },
        });
        const secondStayReservation = await book(orgA.id, {
            roomId: secondRoom.id,
            guestName: "Returning Guest",
            guestEmail: "returning@example.com",
            guestPhone: "+880 1722-222222", // same number as above, differently formatted
            checkInDate: "2026-11-10",
            checkOutDate: "2026-11-12",
        });
        assert.equal(
            secondStayReservation.guest.id,
            newPhoneReservation.guest.id,
            "same phone in the same org must reuse the same Guest",
        );
        const guestCountAfterSecond = await prisma.guest.count({
            where: { organizationId: orgA.id, phone: "+8801722222222" },
        });
        assert.equal(
            guestCountAfterSecond,
            1,
            "reusing an existing phone must not create a second Guest",
        );

        // Same phone, different organization — must be a different Guest (no cross-tenant identity).
        const orgBSamePhoneReservation = await book(orgB.id, {
            roomId: roomB.id,
            guestName: "Returning Guest",
            guestEmail: "returning@example.com",
            guestPhone: "01722222222",
            checkInDate: "2026-11-05",
            checkOutDate: "2026-11-06",
        });
        assert.notEqual(
            orgBSamePhoneReservation.guest.id,
            newPhoneReservation.guest.id,
            "the same phone in a different organization must be a different Guest",
        );
        console.log("✓ guest find-or-create + phone-format dedup + org isolation");

        // --- Existing guest name/email update rule ---
        const renamedReservation = await book(orgA.id, {
            roomId: secondRoom.id,
            guestName: "Returning Guest (Renamed)",
            guestPhone: "01722222222",
            checkInDate: "2026-11-20",
            checkOutDate: "2026-11-21",
        });
        assert.equal(
            renamedReservation.guest.name,
            "Returning Guest (Renamed)",
            "latest name must win",
        );
        assert.equal(
            renamedReservation.guest.email,
            "returning@example.com",
            "omitting email on a later booking must not clear the existing Guest email",
        );
        const updatedEmailReservation = await book(orgA.id, {
            roomId: secondRoom.id,
            guestName: "Returning Guest (Renamed)",
            guestEmail: "new-email@example.com",
            guestPhone: "01722222222",
            checkInDate: "2026-11-25",
            checkOutDate: "2026-11-26",
        });
        assert.equal(
            updatedEmailReservation.guest.email,
            "new-email@example.com",
            "a supplied non-empty email must update the Guest",
        );
        console.log("✓ existing guest name/email update rules");

        // --- Changing a reservation's phone relinks it to the correct Guest ---
        const relinkTarget = await book(orgA.id, {
            roomId: secondRoom.id,
            guestName: "Relink Guest",
            guestPhone: "01733333333",
            checkInDate: "2026-12-05",
            checkOutDate: "2026-12-06",
        });
        const relinked = await rebook(orgA.id, relinkTarget.id, { guestPhone: "01744444444" });
        assert.notEqual(
            relinked.guest.id,
            relinkTarget.guest.id,
            "changing the phone must relink the Guest",
        );
        assert.equal(relinked.guest.phone, "+8801744444444");
        const oldGuestStillExists = await findGuestByPhone(orgA.id, "01733333333");
        assert.ok(oldGuestStillExists, "the original Guest must still exist, untouched");
        console.log("✓ reservation phone change relinks to the correct Guest");

        // --- Guest lookup helper (backs the frontend "existing guest" indicator) ---
        const lookupHit = await findGuestByPhone(orgA.id, "01722222222");
        assert.ok(lookupHit);
        assert.equal(lookupHit?.phone, "+8801722222222");
        const lookupMiss = await findGuestByPhone(orgA.id, "01799999999");
        assert.equal(lookupMiss, null);
        console.log("✓ guest lookup by phone");

        // --- Concurrency: two reservations for the same brand-new phone must not duplicate the Guest ---
        const raceRoomA = await prisma.room.create({
            data: {
                organizationId: orgA.id,
                roomTypeId: roomType.id,
                roomNumber: "RACE-A",
                floor: 6,
            },
        });
        const raceRoomB = await prisma.room.create({
            data: {
                organizationId: orgA.id,
                roomTypeId: roomType.id,
                roomNumber: "RACE-B",
                floor: 6,
            },
        });
        const guestRaceResults = await Promise.allSettled([
            book(orgA.id, {
                roomId: raceRoomA.id,
                guestName: "Race Guest A",
                guestPhone: "01755555555",
                checkInDate: "2026-12-10",
                checkOutDate: "2026-12-11",
            }),
            book(orgA.id, {
                roomId: raceRoomB.id,
                guestName: "Race Guest B",
                guestPhone: "01755555555",
                checkInDate: "2026-12-10",
                checkOutDate: "2026-12-11",
            }),
        ]);
        const raceFulfilled = guestRaceResults.filter(
            (r): r is PromiseFulfilledResult<Awaited<ReturnType<typeof createReservation>>> =>
                r.status === "fulfilled",
        );
        assert.equal(
            raceFulfilled.length,
            2,
            "both bookings succeed — different rooms, no availability conflict",
        );
        const [raceA, raceB] = raceFulfilled;
        assert.ok(raceA && raceB);
        assert.equal(
            raceA.value.guest.id,
            raceB.value.guest.id,
            "concurrent bookings for the same new phone must resolve to one Guest",
        );
        const raceGuestCount = await prisma.guest.count({
            where: { organizationId: orgA.id, phone: "+8801755555555" },
        });
        assert.equal(raceGuestCount, 1, "no duplicate Guest from the concurrent requests");
        console.log("✓ concurrent bookings for a new phone do not duplicate the Guest");

        console.log("\nAll reservation checks passed.");
    } finally {
        await prisma.reservation.deleteMany({
            where: { organizationId: { in: [orgA.id, orgB.id] } },
        });
        await prisma.guest.deleteMany({ where: { organizationId: { in: [orgA.id, orgB.id] } } });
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
