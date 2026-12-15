// Runnable self-check for how housekeeping status and reservations interact:
// booking ignores housekeeping state, check-in requires a ready room and an
// empty room, check-out marks the room DIRTY, an occupied room can't be taken
// out of service, rooms with history can't be deleted, check-in opens on the
// arrival date, maintenance blocks and bookings never overlap, and the
// Postgres exclusion constraints back all of it up even if app code is
// bypassed.
// Creates its own temporary organization and deletes everything on exit.
// Run with:
//   pnpm check:room-readiness
import assert from "node:assert/strict";
import { prisma } from "../lib/prisma.js";
import {
    createReservation,
    confirmReservation,
    checkInReservation,
    checkOutReservation,
    getReservation,
} from "../modules/reservations/reservation.service.js";
import {
    createRoomBlock,
    deleteRoom,
    deleteRoomBlock,
    getRoom,
    listRoomBlocks,
    listRooms,
    updateRoomStatus,
} from "../modules/rooms/room.service.js";
import {
    moveReservationRoom,
    updateReservation,
} from "../modules/reservations/reservation.service.js";
import { todayBusinessDate } from "../lib/business-date.js";
import { listHousekeepingRooms } from "../modules/housekeeping/housekeeping.service.js";
import { AppError } from "../core/errors.js";
import type { RoomStatus } from "../generated/prisma/enums.js";
import { ApiExceptionFilter } from "../core/api-exception.filter.js";
import type { ArgumentsHost } from "@nestjs/common";
import type { Response } from "express";

function is409(err: unknown): boolean {
    return err instanceof AppError && err.statusCode === 409;
}

async function main() {
    const suffix = Date.now().toString(36);
    const org = await prisma.organization.create({
        data: {
            name: `E2E Readiness Org ${suffix}`,
            slug: `e2e-readiness-org-${suffix}`,
            city: "Dhaka",
            address: "Test address",
        },
    });

    try {
        const roomType = await prisma.roomType.create({
            data: { organizationId: org.id, name: "Deluxe", capacity: 2, basePrice: "5000" },
        });
        let roomSeq = 0;
        async function newRoom(status: RoomStatus = "CLEAN") {
            roomSeq++;
            return prisma.room.create({
                data: {
                    organizationId: org.id,
                    roomTypeId: roomType.id,
                    roomNumber: `R${roomSeq}`,
                    floor: 1,
                    status,
                },
            });
        }
        let phoneSeq = 0;
        async function confirmedBooking(roomId: string, checkInDate: string, checkOutDate: string) {
            phoneSeq++;
            const r = await createReservation(org.id, {
                roomId,
                guestName: `Guest ${phoneSeq}`,
                guestPhone: `+88017100000${String(phoneSeq).padStart(2, "0")}`,
                checkInDate,
                checkOutDate,
            });
            return confirmReservation(org.id, r.id);
        }
        const setStatus = (id: string, status: RoomStatus) =>
            prisma.room.update({ where: { id }, data: { status } });

        // --- 1. Booking ignores housekeeping state (except OUT_OF_SERVICE). ---
        const dirtyRoom = await newRoom("DIRTY");
        const bookedDirty = await confirmedBooking(dirtyRoom.id, "2020-01-01", "2020-01-03");
        assert.equal(bookedDirty.status, "CONFIRMED", "a DIRTY room can still be booked");
        assert.equal(bookedDirty.roomStatus, "DIRTY", "reservation exposes the room's status");
        console.log("✓ DIRTY room can be booked; reservation exposes roomStatus");

        // --- 2. Check-in requires CLEAN or INSPECTED. ---
        for (const status of ["DIRTY", "CLEANING", "OUT_OF_SERVICE"] as const) {
            await setStatus(dirtyRoom.id, status);
            await assert.rejects(
                () => checkInReservation(org.id, bookedDirty.id),
                is409,
                `check-in must be refused while the room is ${status}`,
            );
            const still = await getReservation(org.id, bookedDirty.id);
            assert.equal(still.status, "CONFIRMED", `refused check-in (${status}) changes nothing`);
        }
        await setStatus(dirtyRoom.id, "INSPECTED");
        assert.equal(
            (await checkInReservation(org.id, bookedDirty.id)).status,
            "CHECKED_IN",
            "INSPECTED room accepts check-in",
        );
        const cleanRoom = await newRoom("CLEAN");
        const bookedClean = await confirmedBooking(cleanRoom.id, "2020-01-01", "2020-01-03");
        assert.equal(
            (await checkInReservation(org.id, bookedClean.id)).status,
            "CHECKED_IN",
            "CLEAN room accepts check-in",
        );
        console.log(
            "✓ check-in refused for DIRTY/CLEANING/OUT_OF_SERVICE, allowed for CLEAN/INSPECTED",
        );

        // --- 3. Occupied room can't be taken out of service; other changes still work. ---
        await assert.rejects(
            () => updateRoomStatus(org.id, cleanRoom.id, "OUT_OF_SERVICE"),
            is409,
            "an occupied room must not go OUT_OF_SERVICE",
        );
        assert.equal(
            (await prisma.room.findUniqueOrThrow({ where: { id: cleanRoom.id } })).status,
            "CLEAN",
            "refused change leaves the status untouched",
        );
        assert.equal(
            (await updateRoomStatus(org.id, cleanRoom.id, "DIRTY")).status,
            "DIRTY",
            "non-OUT_OF_SERVICE changes on an occupied room are unaffected",
        );
        console.log("✓ OUT_OF_SERVICE refused while a guest is checked in");

        // --- 4. Check-out marks the room DIRTY and puts it on the housekeeping list. ---
        await setStatus(cleanRoom.id, "CLEAN");
        const checkedOut = await checkOutReservation(org.id, bookedClean.id);
        assert.equal(checkedOut.status, "CHECKED_OUT");
        assert.equal(checkedOut.roomStatus, "DIRTY", "check-out leaves the room DIRTY");
        const attention = await listHousekeepingRooms(org.id, undefined);
        assert.ok(
            attention.some((item) => item.room.id === cleanRoom.id),
            "a just-vacated room shows up in the default housekeeping list",
        );
        console.log("✓ check-out marks the room DIRTY (visible to housekeeping)");

        // --- 5. Check-out never overrides OUT_OF_SERVICE (legacy data path). ---
        await setStatus(dirtyRoom.id, "OUT_OF_SERVICE"); // bypasses the guard on purpose
        const oosCheckout = await checkOutReservation(org.id, bookedDirty.id);
        assert.equal(oosCheckout.roomStatus, "OUT_OF_SERVICE", "maintenance outranks housekeeping");
        console.log("✓ check-out leaves an OUT_OF_SERVICE room as is");

        // --- 6. One in-house guest per room: overstaying guest blocks the next check-in. ---
        const turnRoom = await newRoom("CLEAN");
        const overstayer = await confirmedBooking(turnRoom.id, "2020-02-01", "2020-02-03");
        await checkInReservation(org.id, overstayer.id);
        const nextGuest = await confirmedBooking(turnRoom.id, "2020-02-03", "2020-02-05");
        await assert.rejects(
            () => checkInReservation(org.id, nextGuest.id),
            is409,
            "check-in must be refused while the previous guest is still checked in",
        );
        await checkOutReservation(org.id, overstayer.id);
        await setStatus(turnRoom.id, "CLEAN");
        assert.equal((await checkInReservation(org.id, nextGuest.id)).status, "CHECKED_IN");
        console.log("✓ same-day turnover works; overstaying guest blocks the next check-in");

        // --- 7. Postgres constraints hold even when app checks are bypassed. ---
        const guestId = (await getReservation(org.id, nextGuest.id)).guest.id;
        const raw = (
            checkInDate: string,
            checkOutDate: string,
            status: "PENDING" | "CHECKED_IN",
            nights = (Date.parse(checkOutDate) - Date.parse(checkInDate)) / 86_400_000,
        ) =>
            prisma.reservation.create({
                data: {
                    organizationId: org.id,
                    roomId: turnRoom.id,
                    guestId,
                    guestName: "Raw",
                    guestPhone: "+8801710000099",
                    checkInDate: new Date(`${checkInDate}T00:00:00Z`),
                    checkOutDate: new Date(`${checkOutDate}T00:00:00Z`),
                    nightlyRate: "1",
                    nightlyRates: Array<string>(nights).fill("1"),
                    status,
                },
            });
        await assert.rejects(
            () => raw("2033-01-01", "2033-01-04", "PENDING", 2),
            (err: unknown) => JSON.stringify(err).includes("reservation_nightly_rates_per_night"),
            "DB must reject a stay without exactly one rate per night",
        );
        await assert.rejects(
            () => raw("2020-02-04", "2020-02-06", "PENDING"),
            (err: unknown) => JSON.stringify(err).includes("reservation_no_overlap"),
            "DB must reject an overlapping active booking",
        );
        await assert.rejects(
            () => raw("2031-01-01", "2031-01-02", "CHECKED_IN"),
            (err: unknown) => JSON.stringify(err).includes("reservation_one_checked_in_per_room"),
            "DB must reject a second CHECKED_IN reservation for the same room",
        );
        // The API surfaces a constraint hit as a 409 conflict, not a 400/500.
        const dbError = await raw("2020-02-04", "2020-02-06", "PENDING").catch((e: unknown) => e);
        let sent: { status?: number; body?: { error: { message: string } } } = {};
        const res = {
            status(code: number) {
                sent.status = code;
                return this;
            },
            json(body: { error: { message: string } }) {
                sent.body = body;
            },
        } as unknown as Response;
        new ApiExceptionFilter().catch(dbError, {
            switchToHttp: () => ({ getRequest: () => ({}), getResponse: () => res }),
        } as ArgumentsHost);
        assert.equal(sent.status, 409, "constraint violation maps to HTTP 409");
        assert.match(sent.body?.error.message ?? "", /not available/);
        sent = {};
        const adjacent = await raw("2020-02-05", "2020-02-07", "PENDING");
        assert.ok(adjacent.id, "back-to-back stays ([) ranges) are allowed by the DB");
        console.log(
            "✓ Postgres exclusion constraints back up overlap + single-occupant rules (API returns 409)",
        );

        // --- 8. Rooms with reservation history can't be deleted; empty ones can. ---
        await assert.rejects(
            () => deleteRoom(org.id, cleanRoom.id),
            is409,
            "a room with reservation history must not be deletable",
        );
        const emptyRoom = await newRoom();
        await deleteRoom(org.id, emptyRoom.id);
        assert.equal(await prisma.room.count({ where: { id: emptyRoom.id } }), 0);
        console.log("✓ delete refused for rooms with history, allowed for unused rooms");

        // Dates relative to the hotel's business date (Asia/Dhaka).
        function day(offset: number): string {
            const d = new Date(`${todayBusinessDate()}T00:00:00Z`);
            d.setUTCDate(d.getUTCDate() + offset);
            return d.toISOString().slice(0, 10);
        }

        // --- 9. Check-in opens on the arrival date, not before. ---
        const earlyRoom = await newRoom("CLEAN");
        const tomorrowArrival = await confirmedBooking(earlyRoom.id, day(1), day(3));
        await assert.rejects(
            () => checkInReservation(org.id, tomorrowArrival.id),
            (err: unknown) => is409(err) && /arrival date/.test((err as Error).message),
            "check-in before the arrival date must be refused",
        );
        const moved = await updateReservation(org.id, tomorrowArrival.id, {
            checkInDate: day(0),
        });
        assert.equal(
            (await checkInReservation(org.id, moved.id)).status,
            "CHECKED_IN",
            "early arrival works once the check-in date is moved to today",
        );
        console.log("✓ check-in refused before the arrival date; allowed after moving the date");

        // --- 10. Maintenance blocks: bookings and blocks never overlap. ---
        const blockRoom = await newRoom("CLEAN");
        const block = await createRoomBlock(org.id, blockRoom.id, {
            startDate: day(10),
            endDate: day(15),
            reason: "AC replacement",
        });
        assert.deepEqual(
            (await listRoomBlocks(org.id, blockRoom.id)).map((b) => b.id),
            [block.id],
            "upcoming block is listed",
        );
        await assert.rejects(
            () => confirmedBooking(blockRoom.id, day(12), day(13)),
            (err: unknown) => is409(err) && /maintenance/.test((err as Error).message),
            "booking inside a block must be refused",
        );
        await assert.rejects(
            () => confirmedBooking(blockRoom.id, day(8), day(11)),
            is409,
            "booking overlapping the block's start must be refused",
        );
        const adjacentBefore = await confirmedBooking(blockRoom.id, day(8), day(10));
        const adjacentAfter = await confirmedBooking(blockRoom.id, day(15), day(17));
        assert.ok(
            adjacentBefore.id && adjacentAfter.id,
            "bookings touching the block edges are fine",
        );
        await assert.rejects(
            () => updateReservation(org.id, adjacentAfter.id, { checkInDate: day(14) }),
            is409,
            "moving a booking into a block must be refused",
        );
        console.log("✓ bookings refused inside a block, allowed right up to its edges");

        await assert.rejects(
            () =>
                createRoomBlock(org.id, blockRoom.id, {
                    startDate: day(9),
                    endDate: day(10),
                    reason: "Paint",
                }),
            (err: unknown) => is409(err) && /Guest \d+/.test((err as Error).message),
            "a block over an existing booking must be refused, naming the guest",
        );
        await assert.rejects(
            () =>
                createRoomBlock(org.id, blockRoom.id, {
                    startDate: day(14),
                    endDate: day(15),
                    reason: "Overlap",
                }),
            is409,
            "overlapping blocks must be refused",
        );
        await assert.rejects(
            () =>
                createRoomBlock(org.id, blockRoom.id, {
                    startDate: day(-5),
                    endDate: day(0),
                    reason: "Past",
                }),
            (err: unknown) => err instanceof AppError && err.statusCode === 422,
            "a block that has already ended must be refused",
        );
        await assert.rejects(
            () =>
                prisma.roomBlock.create({
                    data: {
                        organizationId: org.id,
                        roomId: blockRoom.id,
                        startDate: new Date(`${day(11)}T00:00:00Z`),
                        endDate: new Date(`${day(12)}T00:00:00Z`),
                        reason: "Raw",
                    },
                }),
            (err: unknown) => JSON.stringify(err).includes("room_block_no_overlap"),
            "DB must reject overlapping blocks even if app checks are bypassed",
        );
        console.log(
            "✓ blocks refused over bookings, over other blocks, in the past, and at the DB",
        );

        // Active-today block surfaces on the room; a future one doesn't.
        assert.equal((await getRoom(org.id, blockRoom.id)).activeBlock, null);
        const todayRoom = await newRoom("CLEAN");
        const todayBlock = await createRoomBlock(org.id, todayRoom.id, {
            startDate: day(0),
            endDate: day(2),
            reason: "Plumbing",
        });
        const listed = (await listRooms(org.id)).find((r) => r.id === todayRoom.id);
        assert.equal(listed?.activeBlock?.id, todayBlock.id, "room list exposes today's block");
        console.log("✓ room list exposes the block active today");

        // Removing a block frees its dates; other tenants can't touch it.
        await assert.rejects(
            () => deleteRoomBlock("some-other-org", blockRoom.id, block.id),
            (err: unknown) => err instanceof AppError && err.statusCode === 404,
        );
        await assert.rejects(
            () => listRoomBlocks("some-other-org", blockRoom.id),
            (err: unknown) => err instanceof AppError && err.statusCode === 404,
        );
        await deleteRoomBlock(org.id, blockRoom.id, block.id);
        assert.ok((await confirmedBooking(blockRoom.id, day(12), day(13))).id);
        console.log("✓ deleting a block frees its dates; tenant isolation holds");

        // --- 11. Early check-out can bill only the nights stayed. ---
        const earlyRoom2 = await newRoom("CLEAN");
        const longStay = await confirmedBooking(earlyRoom2.id, day(-2), day(3));
        await checkInReservation(org.id, longStay.id);
        const shortened = await checkOutReservation(org.id, longStay.id, { shortenStay: true });
        assert.equal(shortened.checkOutDate, day(0), "departure moved to today");
        assert.equal(shortened.totalNights, 2, "billed 2 nights instead of 5");
        const sameDayRoom = await newRoom("CLEAN");
        const sameDay = await confirmedBooking(sameDayRoom.id, day(0), day(2));
        await checkInReservation(org.id, sameDay.id);
        const minOne = await checkOutReservation(org.id, sameDay.id, { shortenStay: true });
        assert.equal(minOne.totalNights, 1, "same-day departure still bills one night");
        const keepRoom = await newRoom("CLEAN");
        const keep = await confirmedBooking(keepRoom.id, day(-1), day(2));
        await checkInReservation(org.id, keep.id);
        assert.equal(
            (await checkOutReservation(org.id, keep.id)).totalNights,
            3,
            "default keeps the full booking",
        );
        console.log("✓ early check-out bills nights stayed (min 1) only when asked");

        // --- 12. Edit guards once the guest is in / the stay is closed. ---
        const inHouseRoom = await newRoom("CLEAN");
        const inHouse = await confirmedBooking(inHouseRoom.id, day(-1), day(2));
        await checkInReservation(org.id, inHouse.id);
        await assert.rejects(
            () => updateReservation(org.id, inHouse.id, { checkInDate: day(-2) }),
            is409,
        );
        await assert.rejects(
            () => updateReservation(org.id, inHouse.id, { roomId: earlyRoom2.id }),
            is409,
        );
        const extended = await updateReservation(org.id, inHouse.id, { checkOutDate: day(4) });
        assert.equal(extended.checkOutDate, day(4), "extending an in-house stay works");
        await assert.rejects(
            () => updateReservation(org.id, keep.id, { checkOutDate: day(5) }),
            is409,
            "a checked-out stay's dates are closed",
        );
        console.log("✓ in-house: only departure editable (extend works); closed stays locked");

        // --- 13. Room move. ---
        const moveTo = await newRoom("CLEAN");
        const dirtyTarget = await newRoom("DIRTY");
        await assert.rejects(
            () => moveReservationRoom(org.id, inHouse.id, dirtyTarget.id),
            is409,
            "target must be ready",
        );
        await assert.rejects(
            () => moveReservationRoom(org.id, inHouse.id, inHouseRoom.id),
            (e: unknown) => e instanceof AppError && e.statusCode === 422,
        );
        const busy = await confirmedBooking(blockRoom.id, day(3), day(5));
        assert.ok(busy.id);
        await assert.rejects(
            () => moveReservationRoom(org.id, inHouse.id, blockRoom.id),
            is409,
            "target booked during the stay",
        );
        const { reservation: moved2, fromRoom } = await moveReservationRoom(
            org.id,
            inHouse.id,
            moveTo.id,
        );
        assert.equal(moved2.roomNumber, moveTo.roomNumber);
        assert.equal(fromRoom, inHouseRoom.roomNumber);
        assert.equal(
            (await prisma.room.findUniqueOrThrow({ where: { id: inHouseRoom.id } })).status,
            "DIRTY",
            "old room goes to housekeeping",
        );
        await assert.rejects(
            () => moveReservationRoom(org.id, busy.id, moveTo.id),
            is409,
            "only checked-in guests move",
        );
        console.log("✓ room move: ready + free target only, old room DIRTY, checked-in only");

        console.log("\nAll room readiness checks passed.");
    } finally {
        await prisma.reservation.deleteMany({ where: { organizationId: org.id } });
        await prisma.roomBlock.deleteMany({ where: { organizationId: org.id } });
        await prisma.guest.deleteMany({ where: { organizationId: org.id } });
        await prisma.room.deleteMany({ where: { organizationId: org.id } });
        await prisma.roomType.deleteMany({ where: { organizationId: org.id } });
        await prisma.organization.delete({ where: { id: org.id } });
    }
}

main()
    .catch((err) => {
        console.error(err);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
