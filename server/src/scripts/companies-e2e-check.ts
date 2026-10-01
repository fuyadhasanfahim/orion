// Runnable self-check for company accounts (city ledger) and shift closing:
// moving a folio balance to a company, credit limits, refund limits, company
// payments and voids, the running statement, money stats, the shift's
// takings by method and the counted-cash difference. Creates its own
// temporary user/organizations and deletes everything on exit:
//   pnpm check:companies
import assert from "node:assert/strict";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../core/errors.js";
import { createReservation } from "../modules/reservations/reservation.service.js";
import { recordPayment, voidPayment } from "../modules/billing/billing.service.js";
import { createPaymentSchema } from "../modules/billing/billing.schema.js";
import {
    createCompany,
    getCompanyStatement,
    listCompanies,
    recordCompanyPayment,
    updateCompany,
    voidCompanyPayment,
} from "../modules/companies/company.service.js";
import { createCompanySchema } from "../modules/companies/company.schema.js";
import { closeShift, getCurrentShift, listShiftCloses } from "../modules/shifts/shift.service.js";
import { getBillingStats } from "../modules/stats/stats.service.js";

const is = (status: number) => (err: unknown) =>
    err instanceof AppError && err.statusCode === status;

async function main() {
    const suffix = Date.now().toString(36);
    const user = await prisma.user.create({
        data: {
            id: `company-check-${suffix}`,
            name: "Cashier",
            email: `cashier-${suffix}@example.test`,
        },
    });
    const createOrg = (tag: string) =>
        prisma.organization.create({
            data: {
                name: `E2E Ledger ${tag} ${suffix}`,
                slug: `e2e-ledger-${tag.toLowerCase()}-${suffix}`,
                city: "Dhaka",
                address: "x",
            },
        });
    const org = await createOrg("A");
    const otherOrg = await createOrg("B");
    const orgIds = [org.id, otherOrg.id];

    try {
        const roomType = await prisma.roomType.create({
            data: { organizationId: org.id, name: "Std", capacity: 2, basePrice: "5000" },
        });
        let n = 0;
        // A 2-night stay: ৳10,000 on the folio (no VAT / SC in this hotel).
        async function stay() {
            const room = await prisma.room.create({
                data: {
                    organizationId: org.id,
                    roomTypeId: roomType.id,
                    roomNumber: `L${++n}`,
                    floor: 1,
                },
            });
            return createReservation(org.id, {
                roomId: room.id,
                guestName: `Guest ${n}`,
                guestPhone: `+88017400000${String(n).padStart(2, "0")}`,
                checkInDate: "2020-04-01",
                checkOutDate: "2020-04-03",
            });
        }
        const pay = (reservationId: string, input: Record<string, unknown>) =>
            recordPayment(org.id, reservationId, user.id, createPaymentSchema.parse(input));

        // --- 1. Company setup ---
        const acme = await createCompany(
            org.id,
            createCompanySchema.parse({ name: "Acme Ltd", creditLimit: "15000" }),
        );
        await assert.rejects(
            () => createCompany(org.id, createCompanySchema.parse({ name: "Acme Ltd" })),
            is(409),
        );
        const foreign = await createCompany(
            otherOrg.id,
            createCompanySchema.parse({ name: "Other Co" }),
        );
        assert.equal(
            createPaymentSchema.safeParse({ method: "CITY_LEDGER", amount: "1" }).success,
            false,
        );
        assert.equal(
            createPaymentSchema.safeParse({
                type: "REFUND",
                method: "CITY_LEDGER",
                companyId: acme.id,
                amount: "1",
            }).success,
            false,
        );
        console.log("✓ companies are unique per hotel; a city-ledger payment needs a company");

        // --- 2. Moving a folio to the company account ---
        const r1 = await stay();
        await pay(r1.id, { method: "CASH", amount: "2000" });
        await assert.rejects(
            () => pay(r1.id, { method: "CITY_LEDGER", companyId: acme.id, amount: "8000.01" }),
            is(409),
            "only the outstanding balance moves",
        );
        await assert.rejects(
            () => pay(r1.id, { method: "CITY_LEDGER", companyId: foreign.id, amount: "100" }),
            is(404),
        );
        let folio = await pay(r1.id, { method: "CITY_LEDGER", companyId: acme.id, amount: "8000" });
        assert.equal(folio.totals.balance, "0.00");
        await assert.rejects(
            () => pay(r1.id, { type: "REFUND", method: "CASH", amount: "2000.01" }),
            is(409),
            "the city-ledger part was never cash — only the ৳2,000 can be refunded",
        );

        const r2 = await stay();
        await assert.rejects(
            () => pay(r2.id, { method: "CITY_LEDGER", companyId: acme.id, amount: "7000.01" }),
            is(409),
            "credit limit: 8,000 owing + 7,000.01 > 15,000",
        );
        await pay(r2.id, { method: "CITY_LEDGER", companyId: acme.id, amount: "7000" });
        assert.equal((await listCompanies(org.id))[0]!.balance, "15000.00");
        console.log("✓ folio balance moves to the company; credit limit and refund limit hold");

        // --- 3. Company pays; statement and voids ---
        await recordCompanyPayment(org.id, acme.id, user.id, {
            method: "BANK_TRANSFER",
            amount: "10000",
            reference: "CHQ-1",
        });
        let statement = await getCompanyStatement(org.id, acme.id);
        assert.equal(statement.company.balance, "5000.00");
        assert.deepEqual(statement.entries.map((e) => [e.kind, e.balance]).reverse(), [
            ["CHARGE", "8000.00"],
            ["CHARGE", "15000.00"],
            ["PAYMENT", "5000.00"],
        ]);
        const paymentId = statement.entries[0]!.id;
        await voidCompanyPayment(org.id, acme.id, paymentId, user.id, "Cheque bounced");
        await assert.rejects(
            () => voidCompanyPayment(org.id, acme.id, paymentId, user.id, "again"),
            is(409),
        );
        statement = await getCompanyStatement(org.id, acme.id);
        assert.equal(statement.company.balance, "15000.00");
        assert.equal(statement.entries[0]!.voided?.reason, "Cheque bounced");

        const clId = folio.payments.find((p) => p.method === "CITY_LEDGER")!.id;
        folio = await voidPayment(org.id, r1.id, clId, user.id, "Wrong company");
        assert.equal(folio.totals.balance, "8000.00", "voiding the transfer reopens the folio");
        assert.equal((await getCompanyStatement(org.id, acme.id)).company.balance, "7000.00");

        await updateCompany(org.id, acme.id, { active: false });
        await assert.rejects(
            () => pay(r1.id, { method: "CITY_LEDGER", companyId: acme.id, amount: "100" }),
            is(409),
            "a closed account takes no charges",
        );
        await assert.rejects(() => getCompanyStatement(otherOrg.id, acme.id), is(404));
        await assert.rejects(
            () =>
                prisma.payment.create({
                    data: {
                        organizationId: org.id,
                        reservationId: r1.id,
                        type: "PAYMENT",
                        method: "CITY_LEDGER",
                        amount: "1",
                        receivedById: user.id,
                    },
                }),
            (err: unknown) => JSON.stringify(err).includes("payment_city_ledger_company"),
        );
        console.log("✓ company payments and voids; running statement; closed accounts; DB check");

        // --- 4. Money stats: transfers aren't collected; company balances are owed ---
        const stats = await getBillingStats(org.id);
        // Cash 2,000 − nothing refunded + 10,000 voided company payment ⇒ 2,000.
        assert.equal(stats.collectedThisMonth, "2000.00");
        // r1 folio 8,000 + r2 folio 3,000 (10,000 − 7,000 moved) + Acme 7,000.
        assert.equal(stats.outstanding, "18000.00");
        console.log(
            "✓ stats: city-ledger isn't cash collected, company balances count as outstanding",
        );

        // --- 5. Shift close ---
        let shift = await getCurrentShift(org.id);
        assert.deepEqual(shift.totals, { CASH: "2000.00" });
        assert.equal(shift.expectedCash, "2000.00");
        await pay(r1.id, { method: "BKASH", amount: "500" });
        await pay(r1.id, { type: "REFUND", method: "CASH", amount: "300" });
        await updateCompany(org.id, acme.id, { active: true });
        await recordCompanyPayment(org.id, acme.id, user.id, { method: "CASH", amount: "1000" });
        shift = await getCurrentShift(org.id);
        assert.deepEqual(shift.totals, { CASH: "2700.00", BKASH: "500.00" });
        assert.equal(shift.paymentCount, 4);
        const closed = await closeShift(org.id, user.id, {
            countedCash: "2600",
            note: "Short 100",
        });
        assert.equal(closed.expectedCash, "2700.00");
        assert.equal(closed.difference, "-100.00");
        assert.equal(closed.closedBy, "Cashier");
        shift = await getCurrentShift(org.id);
        assert.deepEqual(shift.totals, {}, "a new shift starts empty");
        assert.equal(shift.openedAt, closed.closedAt);
        assert.equal((await listShiftCloses(org.id)).length, 1);
        assert.equal((await listShiftCloses(otherOrg.id)).length, 0);
        console.log(
            "✓ shift close: takings by method, counted vs expected cash, new shift starts empty",
        );

        console.log("\nAll company account and shift checks passed.");
    } finally {
        await prisma.shiftClose.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.companyPayment.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.payment.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.company.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.reservation.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.guest.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.room.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.roomType.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.organization.deleteMany({ where: { id: { in: orgIds } } });
        await prisma.user.delete({ where: { id: user.id } });
    }
}

main()
    .catch((err) => {
        console.error(err);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
