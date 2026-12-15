// Runnable self-check for the Housekeeping module: tenant-scoped room list,
// room-type/status exposure, CHECKED_IN occupancy derivation, every status
// filter (including ALL), status mutation via the existing Room status
// endpoint/transition matrix, and authorization/tenant isolation. Creates
// its own temporary organizations and deletes them all on exit. Run with:
//   npm run check:housekeeping
import assert from "node:assert/strict";
import { prisma } from "../lib/prisma.js";
import { listHousekeepingRooms } from "../modules/housekeeping/housekeeping.service.js";
import { updateRoomStatus } from "../modules/rooms/room.service.js";
import { AppError } from "../core/errors.js";
import { requireTenantMutationAccess } from "../middlewares/require-tenant-context.js";
import type { Request, Response, NextFunction } from "express";
import type { TenantScopedRequest } from "../middlewares/require-tenant-context.js";

async function main() {
    const suffix = Date.now().toString(36);
    const orgA = await prisma.organization.create({
        data: {
            name: `Housekeeping E2E Org A ${suffix}`,
            slug: `hk-e2e-org-a-${suffix}`,
            city: "Dhaka",
            address: "Test address",
        },
    });
    const orgB = await prisma.organization.create({
        data: {
            name: `Housekeeping E2E Org B ${suffix}`,
            slug: `hk-e2e-org-b-${suffix}`,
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

        const dirtyRoom = await prisma.room.create({
            data: {
                organizationId: orgA.id,
                roomTypeId: roomType.id,
                roomNumber: "101",
                floor: 1,
                status: "DIRTY",
            },
        });
        const cleaningRoom = await prisma.room.create({
            data: {
                organizationId: orgA.id,
                roomTypeId: roomType.id,
                roomNumber: "102",
                floor: 1,
                status: "CLEANING",
            },
        });
        const inspectedRoom = await prisma.room.create({
            data: {
                organizationId: orgA.id,
                roomTypeId: roomType.id,
                roomNumber: "103",
                floor: 1,
                status: "INSPECTED",
            },
        });
        const cleanRoom = await prisma.room.create({
            data: {
                organizationId: orgA.id,
                roomTypeId: roomType.id,
                roomNumber: "104",
                floor: 1,
                status: "CLEAN",
            },
        });
        const oosRoom = await prisma.room.create({
            data: {
                organizationId: orgA.id,
                roomTypeId: roomType.id,
                roomNumber: "105",
                floor: 1,
                status: "OUT_OF_SERVICE",
            },
        });

        // --- 1-3. Tenant-scoped list exposes room status and room-type info. ---
        const all = await listHousekeepingRooms(orgA.id, "ALL");
        assert.equal(all.length, 5, "ALL must return every room in the organization");
        const dirtyItem = all.find((item) => item.room.id === dirtyRoom.id);
        assert.equal(dirtyItem?.room.status, "DIRTY", "room status must be exposed correctly");
        assert.equal(dirtyItem?.room.roomType.name, "Deluxe", "room type name must be exposed");
        console.log("✓ tenant-scoped list exposes room status and room type info");

        // --- 4. Occupancy reflects an active CHECKED_IN reservation. ---
        const guest = await prisma.guest.create({
            data: { organizationId: orgA.id, name: "Jane Doe", phone: "+8801700000001" },
        });
        await prisma.reservation.create({
            data: {
                organizationId: orgA.id,
                roomId: dirtyRoom.id,
                guestId: guest.id,
                guestName: guest.name,
                guestPhone: guest.phone,
                checkInDate: new Date("2029-01-01T00:00:00.000Z"),
                checkOutDate: new Date("2029-01-05T00:00:00.000Z"),
                nightlyRate: "5000",
                nightlyRates: ["5000", "5000", "5000", "5000"],
                status: "CHECKED_IN",
            },
        });
        const afterCheckIn = await listHousekeepingRooms(orgA.id, "ALL");
        const occupied = afterCheckIn.find((item) => item.room.id === dirtyRoom.id);
        const vacant = afterCheckIn.find((item) => item.room.id === cleaningRoom.id);
        assert.equal(occupied?.occupancy.occupied, true, "a CHECKED_IN room must report occupied");
        assert.equal(
            vacant?.occupancy.occupied,
            false,
            "a room without a CHECKED_IN stay must report vacant",
        );
        console.log("✓ occupancy correctly reflects a CHECKED_IN reservation");

        // --- 5-10. Every status filter, plus ALL. ---
        const dirtyFiltered = await listHousekeepingRooms(orgA.id, "DIRTY");
        assert.deepEqual(
            dirtyFiltered.map((i) => i.room.id),
            [dirtyRoom.id],
            "DIRTY filter",
        );
        const cleaningFiltered = await listHousekeepingRooms(orgA.id, "CLEANING");
        assert.deepEqual(
            cleaningFiltered.map((i) => i.room.id),
            [cleaningRoom.id],
            "CLEANING filter",
        );
        const inspectedFiltered = await listHousekeepingRooms(orgA.id, "INSPECTED");
        assert.deepEqual(
            inspectedFiltered.map((i) => i.room.id),
            [inspectedRoom.id],
            "INSPECTED filter",
        );
        const cleanFiltered = await listHousekeepingRooms(orgA.id, "CLEAN");
        assert.deepEqual(
            cleanFiltered.map((i) => i.room.id),
            [cleanRoom.id],
            "CLEAN filter",
        );
        const oosFiltered = await listHousekeepingRooms(orgA.id, "OUT_OF_SERVICE");
        assert.deepEqual(
            oosFiltered.map((i) => i.room.id),
            [oosRoom.id],
            "OUT_OF_SERVICE filter",
        );
        const allFiltered = await listHousekeepingRooms(orgA.id, "ALL");
        assert.equal(allFiltered.length, 5, "ALL filter returns every room");
        console.log("✓ DIRTY/CLEANING/INSPECTED/CLEAN/OUT_OF_SERVICE/ALL filters all work");

        // --- 11. Default (no filter) shows the attention subset. ---
        const defaultView = await listHousekeepingRooms(orgA.id, undefined);
        assert.deepEqual(
            defaultView.map((i) => i.room.id).sort(),
            [dirtyRoom.id, cleaningRoom.id, inspectedRoom.id].sort(),
            "default view must show only DIRTY/CLEANING/INSPECTED rooms",
        );
        console.log("✓ default (no status param) shows the attention subset");

        // --- 12-13. Status mutation reuses the existing Room status endpoint's
        // transition matrix: valid transitions apply, invalid ones are rejected. ---
        const cleaned = await updateRoomStatus(orgA.id, dirtyRoom.id, "CLEANING");
        assert.equal(cleaned.status, "CLEANING", "valid transition (DIRTY -> CLEANING) must apply");
        await assert.rejects(
            () => updateRoomStatus(orgA.id, cleanRoom.id, "CLEANING"),
            (err: unknown) => err instanceof AppError && err.statusCode === 409,
            "invalid transition (CLEAN -> CLEANING) must be rejected by the same transition matrix",
        );
        console.log("✓ status mutation reuses the existing Room status transition matrix");

        // --- 14. PLATFORM_VIEW is read-only for status mutation. ---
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
        const platformViewError = runGuard({ mode: "PLATFORM_VIEW", role: "SUPER_ADMIN" });
        assert.ok(
            platformViewError instanceof AppError && platformViewError.statusCode === 403,
            "PLATFORM_VIEW must remain read-only for housekeeping status mutation",
        );
        console.log("✓ PLATFORM_VIEW is read-only");

        // --- 15. Tenant isolation. ---
        const roomB = await prisma.room.create({
            data: {
                organizationId: orgB.id,
                roomTypeId: roomTypeB.id,
                roomNumber: "201",
                floor: 2,
            },
        });
        const orgAView = await listHousekeepingRooms(orgA.id, "ALL");
        assert.ok(
            !orgAView.some((item) => item.room.id === roomB.id),
            "org A's housekeeping list must not include org B's rooms",
        );
        await assert.rejects(
            () => updateRoomStatus(orgA.id, roomB.id, "DIRTY"),
            (err: unknown) => err instanceof AppError && err.statusCode === 404,
            "org A must not be able to mutate org B's room status",
        );
        console.log("✓ tenant isolation preserved for the housekeeping list and status mutation");

        console.log("\nAll housekeeping checks passed.");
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
    .finally(async () => {
        await prisma.$disconnect();
        process.exit(process.exitCode ?? 0);
    });
