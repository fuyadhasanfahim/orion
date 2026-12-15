// Runnable self-check for rate plans: weekend / season / corporate pricing
// precedence, per-night snapshots on the booking, folio lines per rate run,
// quotes, repricing rules on edits (extend keeps sold nights, plan or room
// type change reprices), early check-out, validation and tenant isolation.
// Creates its own temporary organizations and deletes everything on exit:
//   pnpm check:rate-plans
import assert from "node:assert/strict";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../core/errors.js";
import { addBusinessDays, todayBusinessDate } from "../lib/business-date.js";
import {
    createReservation,
    updateReservation,
    confirmReservation,
    checkInReservation,
    checkOutReservation,
    getReservation,
} from "../modules/reservations/reservation.service.js";
import {
    createRatePlan,
    deleteRatePlan,
    quoteStay,
    updateRatePlan,
} from "../modules/rate-plans/rate-plan.service.js";
import { createRatePlanSchema } from "../modules/rate-plans/rate-plan.schema.js";
import { getFolio } from "../modules/billing/billing.service.js";

const is = (status: number) => (err: unknown) =>
    err instanceof AppError && err.statusCode === status;

async function main() {
    const suffix = Date.now().toString(36);
    const createOrg = (tag: string) =>
        prisma.organization.create({
            data: {
                name: `E2E Rates ${tag} ${suffix}`,
                slug: `e2e-rates-${tag.toLowerCase()}-${suffix}`,
                city: "Dhaka",
                address: "Test address",
            },
        });
    const org = await createOrg("A");
    const otherOrg = await createOrg("B");
    const orgIds = [org.id, otherOrg.id];

    try {
        const roomType = (name: string) =>
            prisma.roomType.create({
                data: { organizationId: org.id, name, capacity: 2, basePrice: "5000" },
            });
        const deluxe = await roomType("Deluxe");
        const standard = await roomType("Standard");
        let seq = 0;
        const room = async (typeId: string) =>
            prisma.room.create({
                data: {
                    organizationId: org.id,
                    roomTypeId: typeId,
                    roomNumber: `R${++seq}`,
                    floor: 1,
                },
            });
        const book = async (
            roomId: string,
            checkInDate: string,
            checkOutDate: string,
            ratePlanId?: string,
        ) =>
            createReservation(org.id, {
                roomId,
                guestName: `Guest ${seq}`,
                guestPhone: `+88017300000${String(seq).padStart(2, "0")}`,
                checkInDate,
                checkOutDate,
                ratePlanId,
            });

        // --- 1. Validation ---
        const bad = [
            { name: "S", kind: "SEASONAL", adjustment: "FIXED", value: "1" },
            { name: "W", kind: "WEEKEND", adjustment: "PERCENT", value: "10" },
            { name: "P", kind: "CORPORATE", adjustment: "PERCENT", value: "600" },
            { name: "N", kind: "CORPORATE", adjustment: "FIXED", value: "-5" },
            {
                name: "D",
                kind: "SEASONAL",
                adjustment: "FIXED",
                value: "1",
                startDate: "2030-02-01",
                endDate: "2030-01-01",
            },
        ];
        for (const input of bad) {
            assert.equal(
                createRatePlanSchema.safeParse(input).success,
                false,
                JSON.stringify(input),
            );
        }
        console.log("✓ plans validate: seasons need dates, weekends need nights, sane values");

        // 2030-01-04 is a Friday. Weekend = Fri + Sat (Bangladesh).
        const weekend = await createRatePlan(
            org.id,
            createRatePlanSchema.parse({
                name: "Weekend",
                kind: "WEEKEND",
                weekdays: [5, 6],
                adjustment: "PERCENT",
                value: "20",
            }),
        );
        const season = await createRatePlan(
            org.id,
            createRatePlanSchema.parse({
                name: "Winter peak",
                kind: "SEASONAL",
                roomTypeId: deluxe.id,
                startDate: "2030-01-05",
                endDate: "2030-01-10",
                adjustment: "FIXED",
                value: "8000",
            }),
        );
        const corporate = await createRatePlan(
            org.id,
            createRatePlanSchema.parse({
                name: "Acme Corp",
                kind: "CORPORATE",
                adjustment: "PERCENT",
                value: "-10",
            }),
        );
        await assert.rejects(
            () =>
                createRatePlan(
                    org.id,
                    createRatePlanSchema.parse({ ...weekendInput(), name: "Weekend" }),
                ),
            is(409),
            "plan names are unique per hotel",
        );
        await assert.rejects(
            () => updateRatePlan(org.id, weekend.id, { weekdays: [] }),
            is(422),
            "an edit is checked against the stored plan",
        );

        // --- 2. Precedence: season > weekend > base ---
        const deluxeRoom = await room(deluxe.id);
        const r1 = await book(deluxeRoom.id, "2030-01-02", "2030-01-07");
        assert.deepEqual(r1.nightlyRates, ["5000.00", "5000.00", "6000.00", "8000.00", "8000.00"]);
        assert.equal(r1.totalAmount, "32000");
        const quote = await quoteStay(org.id, {
            roomId: deluxeRoom.id,
            checkInDate: "2030-01-02",
            checkOutDate: "2030-01-07",
        });
        assert.equal(quote.total, "32000.00");
        assert.deepEqual(
            quote.nights.map((n) => n.plan),
            [null, null, "Weekend", "Winter peak", "Winter peak"],
        );
        console.log("✓ nights priced per rule: season beats weekend beats base; quote matches");

        // --- 3. Folio: one line per run of same-priced nights ---
        const folio = await getFolio(org.id, r1.id);
        assert.deepEqual(
            folio.roomCharges.map((l) => [l.quantity, l.unitPrice, l.amount]),
            [
                [2, "5000.00", "10000.00"],
                [1, "6000.00", "6000.00"],
                [2, "8000.00", "16000.00"],
            ],
        );
        assert.match(folio.roomCharges[1]!.description, /2030-01-04 → 2030-01-05/);
        assert.equal(folio.totals.subtotal, "32000.00");
        console.log("✓ folio splits the room charge into rate runs with their dates");

        // --- 4. Snapshots: editing a plan never reprices; extending keeps sold nights ---
        await updateRatePlan(org.id, weekend.id, { value: "50" });
        assert.deepEqual((await getReservation(org.id, r1.id)).nightlyRates[2], "6000.00");
        const extended = await updateReservation(org.id, r1.id, { checkOutDate: "2030-01-09" });
        assert.deepEqual(extended.nightlyRates, [
            "5000.00",
            "5000.00",
            "6000.00",
            "8000.00",
            "8000.00",
            "8000.00",
            "8000.00",
        ]);
        const later = await updateReservation(org.id, r1.id, { checkInDate: "2030-01-04" });
        assert.equal(later.nightlyRates[0], "6000.00", "kept nights keep their snapshot");
        assert.equal(later.nightlyRates.length, 5);
        console.log("✓ plan edits leave bookings alone; date changes price only the new nights");

        // --- 5. Corporate plan picked on the booking wins; clearing it reprices ---
        const stdRoom = await room(standard.id);
        const r2 = await book(stdRoom.id, "2030-01-04", "2030-01-06", corporate.id);
        assert.deepEqual(r2.nightlyRates, ["4500.00", "4500.00"]);
        assert.equal(r2.ratePlan?.name, "Acme Corp");
        const cleared = await updateReservation(org.id, r2.id, { ratePlanId: null });
        assert.deepEqual(
            cleared.nightlyRates,
            ["7500.00", "7500.00"],
            "weekend +50%, season is Deluxe-only",
        );
        assert.equal(cleared.ratePlan, null);
        // Moving to a different room type reprices from that type's rules.
        const moved = await updateReservation(org.id, r2.id, {
            roomId: (await room(deluxe.id)).id,
        });
        assert.deepEqual(moved.nightlyRates, ["7500.00", "8000.00"]);
        console.log("✓ a picked corporate plan wins; changing plan or room type reprices the stay");

        // --- 6. Inactive / foreign plans ---
        await updateRatePlan(org.id, corporate.id, { active: false });
        await assert.rejects(
            () => book(stdRoom.id, "2030-02-01", "2030-02-02", corporate.id),
            is(409),
        );
        const foreign = await createRatePlan(
            otherOrg.id,
            createRatePlanSchema.parse({
                name: "Other",
                kind: "CORPORATE",
                adjustment: "FIXED",
                value: "1",
            }),
        );
        await assert.rejects(
            () => book(stdRoom.id, "2030-02-01", "2030-02-02", foreign.id),
            is(404),
        );
        await assert.rejects(() => updateRatePlan(org.id, foreign.id, { value: "2" }), is(404));
        console.log("✓ inactive plans can't be picked; another hotel's plan is invisible");

        // --- 7. Early check-out drops the unstayed nights' rates ---
        const today = todayBusinessDate();
        const early = await book(
            (await room(standard.id)).id,
            addBusinessDays(today, -2),
            addBusinessDays(today, 3),
        );
        await confirmReservation(org.id, early.id);
        await checkInReservation(org.id, early.id);
        const out = await checkOutReservation(org.id, early.id, { shortenStay: true });
        assert.equal(out.nightlyRates.length, 2);
        assert.equal(out.totalNights, 2);
        console.log("✓ early check-out bills only the nights stayed");

        // --- 8. Deleting a plan keeps the bookings' prices ---
        await deleteRatePlan(org.id, season.id);
        const kept = await getReservation(org.id, r1.id);
        assert.equal(kept.nightlyRates[1], "8000.00");
        console.log("✓ deleting a plan keeps every booking's snapshotted rates");

        console.log("\nAll rate plan checks passed.");
    } finally {
        await prisma.reservation.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.guest.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.ratePlan.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.room.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.roomType.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.organization.deleteMany({ where: { id: { in: orgIds } } });
    }
}

function weekendInput() {
    return { kind: "WEEKEND", weekdays: [5], adjustment: "PERCENT", value: "1" };
}

main()
    .catch((err) => {
        console.error(err);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
