// Runnable self-check for the Guests list/detail module: tenant isolation,
// search (name/phone/email), pagination, and the reservation-derived summary
// aggregates (reservationCount/totalNights/lastReservationDate). Creates its
// own temporary organizations/rooms/guests/reservations and deletes them all
// on exit — never leaves fixtures behind. Run with:
//   npm run check:guests
import assert from "node:assert/strict";
import { prisma } from "../lib/prisma.js";
import { createReservation } from "../modules/reservations/reservation.service.js";
import {
    listGuests,
    getGuest,
    updateGuest,
    findDuplicateGuests,
    mergeGuests,
} from "../modules/guests/guest.service.js";
import { guestListQuerySchema, updateGuestSchema } from "../modules/guests/guest.schema.js";
import { requireReservationMutationAccess } from "../middlewares/require-tenant-context.js";
import { guestRoutes } from "../modules/guests/guest.routes.js";
import { AppError } from "../core/errors.js";

interface RouterLayer {
    route?: { methods: Record<string, boolean> };
}

async function main() {
    const suffix = Date.now().toString(36);
    const orgA = await prisma.organization.create({
        data: {
            name: `Guest E2E Org A ${suffix}`,
            slug: `guest-e2e-org-a-${suffix}`,
            city: "Dhaka",
            address: "Test address",
        },
    });
    const orgB = await prisma.organization.create({
        data: {
            name: `Guest E2E Org B ${suffix}`,
            slug: `guest-e2e-org-b-${suffix}`,
            city: "Dhaka",
            address: "Test address",
        },
    });
    const emptyOrg = await prisma.organization.create({
        data: {
            name: `Guest E2E Empty Org ${suffix}`,
            slug: `guest-e2e-empty-org-${suffix}`,
            city: "Dhaka",
            address: "Test address",
        },
    });

    try {
        const roomType = await prisma.roomType.create({
            data: { organizationId: orgA.id, name: "Deluxe", capacity: 2, basePrice: "5000" },
        });
        const room1 = await prisma.room.create({
            data: { organizationId: orgA.id, roomTypeId: roomType.id, roomNumber: "G1", floor: 1 },
        });
        const room2 = await prisma.room.create({
            data: { organizationId: orgA.id, roomTypeId: roomType.id, roomNumber: "G2", floor: 1 },
        });
        const roomTypeB = await prisma.roomType.create({
            data: { organizationId: orgB.id, name: "Standard", capacity: 2, basePrice: "3000" },
        });
        const roomB = await prisma.room.create({
            data: { organizationId: orgB.id, roomTypeId: roomTypeB.id, roomNumber: "B1", floor: 1 },
        });

        // --- Fixture data: two reservations for one guest (so aggregates are
        // non-trivial), one reservation for a second guest, one in org B.
        // `createReservation` is called directly here (not through the Zod
        // schema, unlike the real controller), so it trusts its input is
        // already normalized — fixtures use the canonical +8801XXXXXXXXX
        // form up front. The search tests below still search using the
        // local "01..." format, which is what actually exercises the
        // "phone search works against the canonical stored format" rule.
        const stay1 = await createReservation(orgA.id, {
            roomId: room1.id,
            guestName: "Karim Rahman",
            guestEmail: "karim@example.com",
            guestPhone: "+8801711111111",
            checkInDate: "2029-01-01",
            checkOutDate: "2029-01-04", // 3 nights
        });
        const stay2 = await createReservation(orgA.id, {
            roomId: room2.id,
            guestName: "Karim Rahman",
            guestEmail: "karim@example.com",
            guestPhone: "+8801711111111",
            checkInDate: "2029-02-10",
            checkOutDate: "2029-02-12", // 2 nights, later than stay1
        });
        assert.equal(stay1.guest.id, stay2.guest.id, "fixture setup: same guest for both stays");
        const karimGuestId = stay1.guest.id;

        await createReservation(orgA.id, {
            roomId: room1.id,
            guestName: "Fatima Begum",
            guestEmail: "fatima@example.com",
            guestPhone: "+8801722222222",
            checkInDate: "2029-03-01",
            checkOutDate: "2029-03-02",
        });

        await createReservation(orgB.id, {
            roomId: roomB.id,
            guestName: "Cross Tenant Guest",
            guestEmail: "cross@example.com",
            guestPhone: "+8801733333333",
            checkInDate: "2029-01-01",
            checkOutDate: "2029-01-02",
        });

        // --- 1. Guest list returns only current organization's Guests. ---
        const orgAList = await listGuests(orgA.id, guestListQuerySchema.parse({}));
        assert.equal(orgAList.data.length, 2, "org A must see exactly its own 2 guests");
        assert.ok(
            orgAList.data.every((g) => g.name === "Karim Rahman" || g.name === "Fatima Begum"),
            "org A's guest list must not include org B's guest",
        );
        console.log("✓ guest list is tenant-scoped");

        // --- 2, 3, 4. Search by name / phone / email. ---
        const byName = await listGuests(orgA.id, guestListQuerySchema.parse({ search: "karim" }));
        assert.equal(byName.data.length, 1);
        assert.equal(byName.data[0]?.name, "Karim Rahman");
        console.log("✓ search by name (case-insensitive)");

        const byPhone = await listGuests(
            orgA.id,
            guestListQuerySchema.parse({ search: "01722222222" }),
        );
        assert.equal(byPhone.data.length, 1);
        assert.equal(byPhone.data[0]?.name, "Fatima Begum");
        console.log("✓ search by phone (local format against canonical +880 storage)");

        const byEmail = await listGuests(
            orgA.id,
            guestListQuerySchema.parse({ search: "fatima@example.com" }),
        );
        assert.equal(byEmail.data.length, 1);
        assert.equal(byEmail.data[0]?.name, "Fatima Begum");
        console.log("✓ search by email");

        const noMatch = await listGuests(orgA.id, guestListQuerySchema.parse({ search: "nobody" }));
        assert.equal(noMatch.data.length, 0);
        console.log("✓ search with no matches returns an empty list, not an error");

        // --- 5. Pagination works. ---
        const page1 = await listGuests(
            orgA.id,
            guestListQuerySchema.parse({ page: 1, pageSize: 1 }),
        );
        assert.equal(page1.data.length, 1);
        assert.equal(page1.pagination.total, 2);
        assert.equal(page1.pagination.totalPages, 2);
        const page2 = await listGuests(
            orgA.id,
            guestListQuerySchema.parse({ page: 2, pageSize: 1 }),
        );
        assert.equal(page2.data.length, 1);
        assert.notEqual(
            page1.data[0]?.id,
            page2.data[0]?.id,
            "different pages must return different guests",
        );
        const maxPageSize = guestListQuerySchema.safeParse({ pageSize: 1000 });
        assert.equal(maxPageSize.success, false, "pageSize must be capped, not client-controlled");
        console.log("✓ pagination (page/pageSize, capped page size)");

        // --- 6, 7, 8, 9. Guest detail: correct guest, count, nights, last date. ---
        const karimDetail = await getGuest(orgA.id, karimGuestId);
        assert.equal(karimDetail.guest.name, "Karim Rahman");
        assert.equal(karimDetail.guest.phone, "+8801711111111");
        assert.equal(karimDetail.summary.reservationCount, 2);
        assert.equal(karimDetail.summary.totalNights, 5, "3 nights + 2 nights");
        assert.equal(
            karimDetail.summary.lastReservationDate,
            "2029-02-10",
            "later of the two check-in dates",
        );
        console.log(
            "✓ guest detail: identity + reservationCount + totalNights + lastReservationDate",
        );

        // --- 10. Guest detail returns recent reservations (newest first). ---
        assert.equal(karimDetail.reservations.length, 2);
        assert.equal(karimDetail.reservations[0]?.checkInDate, "2029-02-10", "newest stay first");
        assert.equal(karimDetail.reservations[1]?.checkInDate, "2029-01-01");
        assert.equal(karimDetail.reservations[0]?.roomNumber, "G2");
        assert.ok(karimDetail.reservations[0]?.totalAmount);
        console.log("✓ guest detail reservation history, newest first");

        // --- 11 & 12. Cross-tenant guest lookup / reservation exposure. ---
        await assert.rejects(
            () => getGuest(orgB.id, karimGuestId),
            (err: unknown) => err instanceof AppError && err.statusCode === 404,
            "org B must not be able to fetch org A's guest by id",
        );
        const orgBList = await listGuests(orgB.id, guestListQuerySchema.parse({}));
        assert.equal(orgBList.data.length, 1);
        assert.equal(orgBList.data[0]?.name, "Cross Tenant Guest");
        assert.equal(
            orgBList.data[0]?.reservationCount,
            1,
            "org B's guest aggregate must not include any org A reservation",
        );
        console.log("✓ cross-tenant guest lookup (404) and reservation data isolation");

        // --- 13. PLATFORM_VIEW can read the viewed organization's Guests. ---
        // The service itself has no concept of PLATFORM_VIEW — that's resolved
        // to a concrete organizationId by requireTenantContext before the
        // service ever runs (see require-tenant-context.ts), so calling
        // listGuests/getGuest with that resolved id *is* the platform-view
        // read path (mutations are gated separately — see 14).
        const platformViewRead = await listGuests(orgA.id, guestListQuerySchema.parse({}));
        assert.equal(platformViewRead.data.length, 2);
        console.log("✓ platform-view-equivalent read (resolved organizationId) works");

        // --- 14. Every guest mutation route is behind reservations.manage. ---
        let mutationRoutes = 0;
        for (const layer of guestRoutes.stack as RouterLayer[]) {
            if (!layer.route) continue;
            const methods = Object.keys(layer.route.methods);
            if (methods.every((m) => m === "get")) continue;
            mutationRoutes++;
            const handlers = (layer.route as unknown as { stack: { handle: unknown }[] }).stack.map(
                (l) => l.handle,
            );
            assert.ok(
                handlers.includes(requireReservationMutationAccess),
                `${methods.join(",")} ${(layer.route as unknown as { path: string }).path} must be gated by reservations.manage`,
            );
        }
        assert.equal(mutationRoutes, 2, "PATCH /:id and POST /:id/merge");
        console.log("✓ guest mutations (edit, merge) are gated by reservations.manage");

        // --- 14b. Profile edit, ID documents, duplicates and merge. ---
        const [g1, g2] = orgAList.data;
        const edited = await updateGuest(
            orgA.id,
            g1!.id,
            updateGuestSchema.parse({
                nationality: "Bangladeshi",
                idType: "NID",
                idNumber: "1990123456789",
                dateOfBirth: "1990-05-01",
                address: "Mirpur, Dhaka",
            }),
        );
        assert.equal(edited.idType, "NID");
        assert.equal(edited.dateOfBirth, "1990-05-01");
        assert.equal(
            updateGuestSchema.safeParse({ idType: "PASSPORT", idNumber: null }).success,
            false,
        );
        await assert.rejects(
            () =>
                updateGuest(
                    orgA.id,
                    g2!.id,
                    updateGuestSchema.parse({ idType: "NID", idNumber: "1990123456789" }),
                ),
            (err: unknown) => err instanceof AppError && err.statusCode === 409,
            "the same ID document can't sit on two profiles",
        );
        await assert.rejects(
            () => updateGuest(orgA.id, g2!.id, updateGuestSchema.parse({ phone: g1!.phone })),
            (err: unknown) => err instanceof AppError && err.statusCode === 409,
            "phone already used by another guest",
        );
        const cleared = await updateGuest(
            orgA.id,
            g1!.id,
            updateGuestSchema.parse({ idType: null, idNumber: null }),
        );
        assert.equal(cleared.idNumber, null);
        console.log("✓ guest profile edit: ID pair validation, duplicate phone/ID refused");

        await updateGuest(
            orgA.id,
            g2!.id,
            updateGuestSchema.parse({ name: g1!.name, idType: "PASSPORT", idNumber: "AB1234567" }),
        );
        const dups = await findDuplicateGuests(orgA.id, g1!.id);
        assert.ok(
            dups.some((d) => d.id === g2!.id),
            "same-name guest suggested as a duplicate",
        );
        const beforeKeep = await prisma.reservation.count({ where: { guestId: g1!.id } });
        const beforeDup = await prisma.reservation.count({ where: { guestId: g2!.id } });
        const merged = await mergeGuests(orgA.id, g1!.id, g2!.id);
        assert.equal(merged.movedReservations, beforeDup);
        assert.equal(
            await prisma.reservation.count({ where: { guestId: g1!.id } }),
            beforeKeep + beforeDup,
        );
        assert.equal(await prisma.guest.count({ where: { id: g2!.id } }), 0, "duplicate deleted");
        assert.equal(merged.kept.idNumber, "AB1234567", "missing ID filled from the duplicate");
        await assert.rejects(
            () => mergeGuests(orgB.id, g1!.id, g1!.id),
            (err: unknown) => err instanceof AppError && err.statusCode === 422,
        );
        console.log(
            "✓ duplicates suggested; merge moves reservations, fills gaps, deletes the duplicate",
        );

        // --- 15. Empty organization returns an empty list. ---
        const emptyList = await listGuests(emptyOrg.id, guestListQuerySchema.parse({}));
        assert.equal(emptyList.data.length, 0);
        assert.equal(emptyList.pagination.total, 0);
        assert.equal(emptyList.pagination.totalPages, 1, "totalPages must be at least 1, never 0");
        console.log("✓ empty organization returns an empty list");

        console.log("\nAll guest checks passed.");
    } finally {
        await prisma.reservation.deleteMany({
            where: { organizationId: { in: [orgA.id, orgB.id, emptyOrg.id] } },
        });
        await prisma.guest.deleteMany({
            where: { organizationId: { in: [orgA.id, orgB.id, emptyOrg.id] } },
        });
        await prisma.room.deleteMany({
            where: { organizationId: { in: [orgA.id, orgB.id, emptyOrg.id] } },
        });
        await prisma.roomType.deleteMany({
            where: { organizationId: { in: [orgA.id, orgB.id, emptyOrg.id] } },
        });
        await prisma.organization.deleteMany({
            where: { id: { in: [orgA.id, orgB.id, emptyOrg.id] } },
        });
    }
}

main()
    .catch((err) => {
        console.error(err);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
        // Importing guest.routes.ts (for the read-only route-shape check
        // above) transitively imports the shared better-auth instance,
        // which opens a persistent Redis connection at module load time —
        // fine for the long-running server, but it has no reason to close
        // itself in a one-off script and would otherwise keep the process
        // alive indefinitely after every check has already passed.
        process.exit(process.exitCode ?? 0);
    });
