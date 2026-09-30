// Runnable self-check for how housekeeping status and reservations interact:
// booking ignores housekeeping state, check-in requires a ready room and an
// empty room, check-out marks the room DIRTY, an occupied room can't be taken
// out of service, rooms with history can't be deleted, and the Postgres
// exclusion constraints back all of it up even if app code is bypassed.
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
import { deleteRoom, updateRoomStatus } from "../modules/rooms/room.service.js";
import { listHousekeepingRooms } from "../modules/housekeeping/housekeeping.service.js";
import { AppError } from "../core/errors.js";
import type { RoomStatus } from "../generated/prisma/enums.js";
import { errorHandler } from "../middlewares/error-handler.js";
import type { NextFunction, Request, Response } from "express";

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
        const bookedDirty = await confirmedBooking(dirtyRoom.id, "2030-01-01", "2030-01-03");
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
        const bookedClean = await confirmedBooking(cleanRoom.id, "2030-01-01", "2030-01-03");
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
        const overstayer = await confirmedBooking(turnRoom.id, "2030-02-01", "2030-02-03");
        await checkInReservation(org.id, overstayer.id);
        const nextGuest = await confirmedBooking(turnRoom.id, "2030-02-03", "2030-02-05");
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
        const raw = (checkInDate: string, checkOutDate: string, status: "PENDING" | "CHECKED_IN") =>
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
                    status,
                },
            });
        await assert.rejects(
            () => raw("2030-02-04", "2030-02-06", "PENDING"),
            (err: unknown) => JSON.stringify(err).includes("reservation_no_overlap"),
            "DB must reject an overlapping active booking",
        );
        await assert.rejects(
            () => raw("2031-01-01", "2031-01-02", "CHECKED_IN"),
            (err: unknown) => JSON.stringify(err).includes("reservation_one_checked_in_per_room"),
            "DB must reject a second CHECKED_IN reservation for the same room",
        );
        // The API surfaces a constraint hit as a 409 conflict, not a 400/500.
        const dbError = await raw("2030-02-04", "2030-02-06", "PENDING").catch((e: unknown) => e);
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
        errorHandler(dbError, {} as Request, res, (() => {}) as NextFunction);
        assert.equal(sent.status, 409, "constraint violation maps to HTTP 409");
        assert.match(sent.body?.error.message ?? "", /not available/);
        sent = {};
        const adjacent = await raw("2030-02-05", "2030-02-07", "PENDING");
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

        console.log("\nAll room readiness checks passed.");
    } finally {
        await prisma.reservation.deleteMany({ where: { organizationId: org.id } });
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
