// Runnable self-check for the Room housekeeping/operational status
// foundation: default status, API exposure, status-mutation authorization,
// the transition matrix, OUT_OF_SERVICE reservation-assignment protection,
// and tenant isolation. Creates its own temporary organizations/rooms and
// deletes them all on exit — never leaves fixtures behind. Run with:
//   npm run check:rooms
import assert from "node:assert/strict";
import { prisma } from "../lib/prisma.js";
import { listRooms, getRoom, updateRoomStatus } from "../modules/rooms/room.service.js";
import {
    createReservation,
    updateReservation,
} from "../modules/reservations/reservation.service.js";
import { AppError } from "../core/errors.js";
import { requireTenantMutationAccess } from "../middlewares/require-tenant-context.js";
import type { Request, Response, NextFunction } from "express";
import type { TenantScopedRequest } from "../middlewares/require-tenant-context.js";

async function main() {
    const suffix = Date.now().toString(36);
    const orgA = await prisma.organization.create({
        data: {
            name: `Room E2E Org A ${suffix}`,
            slug: `room-e2e-org-a-${suffix}`,
            city: "Dhaka",
            address: "Test address",
        },
    });
    const orgB = await prisma.organization.create({
        data: {
            name: `Room E2E Org B ${suffix}`,
            slug: `room-e2e-org-b-${suffix}`,
            city: "Dhaka",
            address: "Test address",
        },
    });

    try {
        const roomType = await prisma.roomType.create({
            data: { organizationId: orgA.id, name: "Deluxe", capacity: 2, basePrice: "5000" },
        });
        const roomTypeB = await prisma.roomType.create({
            data: { organizationId: orgB.id, name: "Standard", capacity: 2, basePrice: "3000" },
        });

        function guest(name: string) {
            return {
                guestName: name,
                guestEmail: "guest@example.com",
                guestPhone: "+8801700000000",
            };
        }

        // --- 1. Existing rooms receive the default CLEAN status. ---
        const freshRoom = await prisma.room.create({
            data: { organizationId: orgA.id, roomTypeId: roomType.id, roomNumber: "101", floor: 1 },
        });
        assert.equal(freshRoom.status, "CLEAN", "a newly created room must default to CLEAN");
        console.log("✓ new room defaults to CLEAN");

        // --- 2. Room status is returned by the Rooms API (list + detail). ---
        const list = await listRooms(orgA.id);
        assert.equal(
            list.find((r) => r.id === freshRoom.id)?.status,
            "CLEAN",
            "listRooms must expose status",
        );
        const detail = await getRoom(orgA.id, freshRoom.id);
        assert.equal(detail.status, "CLEAN", "getRoom must expose status");
        console.log("✓ room status is returned by the Rooms API");

        // --- 3-8. Status-mutation authorization (same guard Rooms already uses). ---
        function fakeReq(access: TenantScopedRequest["tenant"]["access"]): Request {
            return { tenant: { organizationId: orgA.id, access } } as unknown as Request;
        }
        function runGuard(access: TenantScopedRequest["tenant"]["access"]): unknown {
            let error: unknown;
            requireTenantMutationAccess(
                fakeReq(access),
                {} as Response,
                ((err?: unknown) => {
                    error = err;
                }) as NextFunction,
            );
            return error;
        }
        for (const role of ["OWNER", "ADMIN", "MANAGER"] as const) {
            const error = runGuard({ mode: "TENANT", role });
            assert.equal(error, undefined, `${role} must be allowed to change room status`);
        }
        console.log("✓ OWNER/ADMIN/MANAGER can change room status");

        for (const role of ["RECEPTIONIST", "HOUSEKEEPER", "ACCOUNTANT", "MAINTENANCE"] as const) {
            const error = runGuard({ mode: "TENANT", role });
            assert.ok(
                error instanceof AppError && error.statusCode === 403,
                `${role} must not be allowed to change room status under existing inventory-mutation rules`,
            );
        }
        console.log(
            "✓ RECEPTIONIST/HOUSEKEEPER/ACCOUNTANT/MAINTENANCE cannot change room status (existing inventory-mutation convention)",
        );

        const platformViewError = runGuard({ mode: "PLATFORM_VIEW", role: "SUPER_ADMIN" });
        assert.ok(
            platformViewError instanceof AppError && platformViewError.statusCode === 403,
            "PLATFORM_VIEW must remain read-only for room status",
        );
        console.log("✓ PLATFORM_VIEW cannot change room status");

        // --- 9. Invalid status transitions are rejected; valid ones apply. ---
        await assert.rejects(
            () => updateRoomStatus(orgA.id, freshRoom.id, "CLEANING"),
            (err: unknown) => err instanceof AppError && err.statusCode === 409,
            "CLEAN -> CLEANING is not in the transition matrix",
        );
        const toDirty = await updateRoomStatus(orgA.id, freshRoom.id, "DIRTY");
        assert.equal(toDirty.status, "DIRTY");
        const toCleaning = await updateRoomStatus(orgA.id, freshRoom.id, "CLEANING");
        assert.equal(toCleaning.status, "CLEANING");
        const toInspected = await updateRoomStatus(orgA.id, freshRoom.id, "INSPECTED");
        assert.equal(toInspected.status, "INSPECTED");
        await assert.rejects(
            () => updateRoomStatus(orgA.id, freshRoom.id, "CLEANING"),
            (err: unknown) => err instanceof AppError && err.statusCode === 409,
            "INSPECTED -> CLEANING is not in the transition matrix",
        );
        const backToClean = await updateRoomStatus(orgA.id, freshRoom.id, "CLEAN");
        assert.equal(backToClean.status, "CLEAN");
        const toOutOfService = await updateRoomStatus(orgA.id, freshRoom.id, "OUT_OF_SERVICE");
        assert.equal(toOutOfService.status, "OUT_OF_SERVICE");
        await assert.rejects(
            () => updateRoomStatus(orgA.id, freshRoom.id, "INSPECTED"),
            (err: unknown) => err instanceof AppError && err.statusCode === 409,
            "OUT_OF_SERVICE -> INSPECTED is not in the transition matrix",
        );
        const backFromOOS = await updateRoomStatus(orgA.id, freshRoom.id, "CLEAN");
        assert.equal(backFromOOS.status, "CLEAN", "OUT_OF_SERVICE -> CLEAN is allowed");
        console.log("✓ status transition matrix (valid transitions apply, invalid ones 409)");

        // --- 10. OUT_OF_SERVICE room cannot be used for a new Reservation. ---
        const oosRoom = await prisma.room.create({
            data: {
                organizationId: orgA.id,
                roomTypeId: roomType.id,
                roomNumber: "OOS",
                floor: 2,
                status: "OUT_OF_SERVICE",
            },
        });
        await assert.rejects(
            () =>
                createReservation(orgA.id, {
                    roomId: oosRoom.id,
                    ...guest("Blocked Guest"),
                    checkInDate: "2029-05-01",
                    checkOutDate: "2029-05-03",
                }),
            (err: unknown) => err instanceof AppError && err.statusCode === 409,
            "an OUT_OF_SERVICE room must not accept a new reservation",
        );
        console.log("✓ OUT_OF_SERVICE room rejected for a new reservation");

        // --- 11. OUT_OF_SERVICE room cannot be selected when changing an existing
        // reservation to a different room, but an existing reservation already ON
        // an (since marked) OUT_OF_SERVICE room stays editable for its other fields. ---
        const okRoom = await prisma.room.create({
            data: { organizationId: orgA.id, roomTypeId: roomType.id, roomNumber: "102", floor: 1 },
        });
        const movable = await createReservation(orgA.id, {
            roomId: okRoom.id,
            ...guest("Movable Guest"),
            checkInDate: "2029-06-01",
            checkOutDate: "2029-06-03",
        });
        await assert.rejects(
            () => updateReservation(orgA.id, movable.id, { roomId: oosRoom.id }),
            (err: unknown) => err instanceof AppError && err.statusCode === 409,
            "changing a reservation onto an OUT_OF_SERVICE room must be rejected",
        );

        const stayOnRoom = await prisma.room.create({
            data: { organizationId: orgA.id, roomTypeId: roomType.id, roomNumber: "103", floor: 1 },
        });
        const staying = await createReservation(orgA.id, {
            roomId: stayOnRoom.id,
            ...guest("Staying Guest"),
            checkInDate: "2029-07-01",
            checkOutDate: "2029-07-03",
        });
        await updateRoomStatus(orgA.id, stayOnRoom.id, "DIRTY");
        await updateRoomStatus(orgA.id, stayOnRoom.id, "OUT_OF_SERVICE");
        const editedNotes = await updateReservation(orgA.id, staying.id, {
            notes: "still editable",
        });
        assert.equal(
            editedNotes.notes,
            "still editable",
            "a reservation must remain editable even if its current room later becomes OUT_OF_SERVICE, as long as the room itself isn't changing",
        );
        console.log(
            "✓ OUT_OF_SERVICE blocks reassignment but leaves an existing reservation on that room editable",
        );

        // --- 12. Non-OUT_OF_SERVICE housekeeping statuses do not affect availability. ---
        const nonBlockingRoom = await prisma.room.create({
            data: { organizationId: orgA.id, roomTypeId: roomType.id, roomNumber: "104", floor: 1 },
        });
        for (const status of ["DIRTY", "CLEANING", "INSPECTED"] as const) {
            await prisma.room.update({ where: { id: nonBlockingRoom.id }, data: { status } });
            const booking = await createReservation(orgA.id, {
                roomId: nonBlockingRoom.id,
                ...guest(`${status} Guest`),
                checkInDate: "2029-08-01",
                checkOutDate: "2029-08-02",
            });
            assert.ok(booking.id, `a ${status} room must remain assignable`);
            await prisma.reservation.delete({ where: { id: booking.id } });
        }
        console.log("✓ DIRTY/CLEANING/INSPECTED do not change existing availability behavior");

        // --- 13. Tenant isolation: org A cannot read or mutate org B's room status. ---
        const roomB = await prisma.room.create({
            data: {
                organizationId: orgB.id,
                roomTypeId: roomTypeB.id,
                roomNumber: "201",
                floor: 2,
            },
        });
        await assert.rejects(
            () => updateRoomStatus(orgA.id, roomB.id, "DIRTY"),
            (err: unknown) => err instanceof AppError && err.statusCode === 404,
            "org A must not be able to change org B's room status",
        );
        await assert.rejects(
            () => getRoom(orgA.id, roomB.id),
            (err: unknown) => err instanceof AppError && err.statusCode === 404,
            "org A must not be able to read org B's room",
        );
        console.log("✓ tenant isolation preserved for room status");

        console.log("\nAll room status checks passed.");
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
    .finally(async () => {
        await prisma.$disconnect();
        process.exit(process.exitCode ?? 0);
    });
