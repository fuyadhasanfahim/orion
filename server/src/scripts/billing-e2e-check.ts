// Runnable self-check for billing: hotel settings, folio math (service
// charge + VAT, paisa rounding), charge/payment voids, refund limits,
// invoice issue/lock/numbering (incl. concurrency), cancelled-stay billing,
// role gates, tenant isolation, and the DB-level money constraints.
// Creates its own temporary users/organizations and deletes everything on
// exit. Run with:
//   pnpm check:billing
import assert from "node:assert/strict";
import type { NextFunction, Request, Response } from "express";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../core/errors.js";
import {
    createReservation,
    confirmReservation,
    checkInReservation,
    cancelReservation,
    updateReservation,
} from "../modules/reservations/reservation.service.js";
import {
    getFolio,
    getInvoice,
    issueInvoice,
    listInvoices,
    listOpenFolios,
    postCharge,
    recordPayment,
    voidCharge,
    voidPayment,
    applyDiscount,
    voidInvoice,
    getReceipt,
    emailInvoice,
} from "../modules/billing/billing.service.js";
import { createPaymentSchema, moneySchema } from "../modules/billing/billing.schema.js";
import { updateHotelSettings, getHotelSettings } from "../modules/settings/settings.service.js";
import { updateHotelSettingsSchema } from "../modules/settings/settings.schema.js";
import {
    requireBillingRead,
    requireBillingVoid,
    requireBillingWrite,
    type TenantScopedRequest,
} from "../middlewares/require-tenant-context.js";
import { todayBusinessDate } from "../lib/business-date.js";
import type { TenantRole } from "../generated/prisma/enums.js";

const latest = <T>(rows: T[]) => rows[rows.length - 1]!;
const is = (status: number) => (err: unknown) =>
    err instanceof AppError && err.statusCode === status;

function runGate(
    gate: (req: Request, res: Response, next: NextFunction) => void,
    access: TenantScopedRequest["tenant"]["access"],
): unknown {
    let result: unknown = "not-called";
    gate(
        { tenant: { organizationId: "x", access } } as unknown as Request,
        {} as Response,
        (err?: unknown) => {
            result = err ?? null;
        },
    );
    return result;
}

async function main() {
    const suffix = Date.now().toString(36);
    const user = await prisma.user.create({
        data: {
            id: `billing-check-${suffix}`,
            name: "Billing Clerk",
            email: `billing-${suffix}@example.com`,
        },
    });
    const createOrg = (tag: string) =>
        prisma.organization.create({
            data: {
                name: `E2E Billing Org ${tag} ${suffix}`,
                slug: `e2e-billing-${tag.toLowerCase()}-${suffix}`,
                city: "Dhaka",
                address: "Test address",
            },
        });
    const org = await createOrg("A");
    const otherOrg = await createOrg("B");
    const orgIds = [org.id, otherOrg.id];

    try {
        // --- 1. Settings ---
        await updateHotelSettings(org.id, {
            vatRate: "15",
            serviceChargeRate: "10",
            phone: "+8801700000000",
            vatRegistrationNo: "000123456-0101",
            checkInTime: "14:00",
            checkOutTime: "12:00",
        });
        const settings = await getHotelSettings(org.id);
        assert.equal(settings.vatRate, "15.00");
        assert.equal(settings.serviceChargeRate, "10.00");
        for (const bad of [{ vatRate: "101" }, { vatRate: "15.555" }, { checkInTime: "25:00" }]) {
            assert.equal(
                updateHotelSettingsSchema.safeParse(bad).success,
                false,
                JSON.stringify(bad),
            );
        }
        await assert.rejects(
            () => prisma.organization.update({ where: { id: org.id }, data: { vatRate: "150" } }),
            (err: unknown) => JSON.stringify(err).includes("organization_vat_rate_range"),
            "DB rejects a VAT rate over 100",
        );
        console.log("✓ hotel settings save, validate, and are range-checked in the DB");

        const roomType = await prisma.roomType.create({
            data: { organizationId: org.id, name: "Deluxe", capacity: 2, basePrice: "5000" },
        });
        let roomSeq = 0;
        async function stay(checkInDate = "2020-03-01", checkOutDate = "2020-03-04") {
            roomSeq++;
            const room = await prisma.room.create({
                data: {
                    organizationId: org.id,
                    roomTypeId: roomType.id,
                    roomNumber: `B${roomSeq}`,
                    floor: 1,
                },
            });
            return createReservation(org.id, {
                roomId: room.id,
                guestName: `Guest ${roomSeq}`,
                guestPhone: `+88017200000${String(roomSeq).padStart(2, "0")}`,
                checkInDate,
                checkOutDate,
            });
        }

        // --- 2. Folio math: 3 nights × 5000, SC 10%, VAT 15% on (sub + SC) ---
        const r = await stay();
        let folio = await getFolio(org.id, r.id);
        assert.equal(folio.roomCharges.length, 1);
        assert.equal(folio.roomCharges[0]!.quantity, 3);
        assert.equal(folio.roomCharges[0]!.amount, "15000.00");
        assert.equal(folio.totals.serviceCharge, "1500.00");
        assert.equal(folio.totals.vatAmount, "2475.00");
        assert.equal(folio.totals.total, "18975.00");
        assert.equal(folio.totals.balance, "18975.00");
        console.log("✓ folio: room charge from nights × snapshot rate, SC then VAT on (sub + SC)");

        // --- 3. Paisa rounding, half-up ---
        folio = await postCharge(org.id, r.id, user.id, {
            category: "FOOD_BEVERAGE",
            description: "Tea",
            quantity: 3,
            unitPrice: "33.33",
        });
        assert.equal(folio.totals.subtotal, "15099.99");
        assert.equal(folio.totals.serviceCharge, "1510.00"); // 1509.999
        assert.equal(folio.totals.vatAmount, "2491.50"); // 2491.4985
        assert.equal(folio.totals.total, "19101.49");
        assert.equal(folio.charges[0]!.postedBy, "Billing Clerk");
        assert.equal(folio.charges[0]!.serviceDate, todayBusinessDate());
        console.log("✓ charges add to the folio; SC/VAT rounded half-up to the paisa");

        // --- 4. Voiding a charge ---
        const teaId = folio.charges[0]!.id;
        folio = await voidCharge(org.id, r.id, teaId, user.id, "Posted to wrong room");
        assert.equal(folio.totals.subtotal, "15000.00");
        assert.equal(folio.charges.length, 1, "voided charge stays on the folio as history");
        assert.equal(folio.charges[0]!.voided?.reason, "Posted to wrong room");
        await assert.rejects(() => voidCharge(org.id, r.id, teaId, user.id, "again"), is(409));
        console.log("✓ voided charges drop out of totals but stay listed with who/why");

        // --- 5. Payments and refunds ---
        folio = await recordPayment(org.id, r.id, user.id, {
            type: "PAYMENT",
            method: "BKASH",
            amount: "10000",
            reference: "TXN123",
        });
        assert.equal(folio.totals.paid, "10000.00");
        assert.equal(folio.totals.balance, "8975.00");
        await assert.rejects(
            () =>
                recordPayment(org.id, r.id, user.id, {
                    type: "REFUND",
                    method: "CASH",
                    amount: "10000.01",
                }),
            is(409),
            "can't refund more than received",
        );
        folio = await recordPayment(org.id, r.id, user.id, {
            type: "REFUND",
            method: "CASH",
            amount: "500",
        });
        assert.equal(folio.totals.refunded, "500.00");
        assert.equal(folio.totals.balance, "9475.00");
        const bkashId = folio.payments.find((p) => p.method === "BKASH")!.id;
        const refundId = folio.payments.find((p) => p.type === "REFUND")!.id;
        await assert.rejects(
            () => voidPayment(org.id, r.id, bkashId, user.id, "bounced"),
            is(409),
            "voiding the payment under an existing refund must be refused",
        );
        await voidPayment(org.id, r.id, refundId, user.id, "Refund not given");
        folio = await getFolio(org.id, r.id);
        assert.equal(folio.totals.balance, "8975.00");
        assert.equal(createPaymentSchema.safeParse({ method: "CASH", amount: "0" }).success, false);
        console.log("✓ payments/refunds update the balance; refund and void limits hold");

        // A pre-arrival stay with an advance payment is an open folio, and the
        // UI is told why it can't be invoiced yet.
        assert.match(folio.invoiceBlockedReason ?? "", /checked in/);
        const openBefore = (await listOpenFolios(org.id)).find((f) => f.reservationId === r.id);
        assert.ok(openBefore, "advance-paid stay is listed as an open folio");
        assert.equal(openBefore.paid, "10000.00");
        assert.equal(openBefore.balance, folio.totals.balance);
        const untouched = await stay("2020-06-01", "2020-06-02");
        assert.ok(
            !(await listOpenFolios(org.id)).some((f) => f.reservationId === untouched.id),
            "a future stay with no billing activity isn't an open folio",
        );
        console.log(
            "✓ open folios list advance-paid stays with the reason they can't be invoiced yet",
        );

        // --- 6. Invoice: not before arrival, then issue + lock ---
        await confirmReservation(org.id, r.id);
        await assert.rejects(
            () => issueInvoice(org.id, r.id, user.id),
            is(409),
            "not before check-in",
        );
        await checkInReservation(org.id, r.id);
        folio = await postCharge(org.id, r.id, user.id, {
            category: "LAUNDRY",
            description: "Laundry",
            quantity: 2,
            unitPrice: "150",
        });
        assert.equal(
            folio.invoiceBlockedReason,
            null,
            "checked-in stay with charges is invoiceable",
        );
        folio = await issueInvoice(org.id, r.id, user.id);
        assert.ok(
            !(await listOpenFolios(org.id)).some((f) => f.reservationId === r.id),
            "an invoiced stay leaves the open folio list",
        );
        assert.match(folio.invoiceBlockedReason ?? "", /Already invoiced/);
        const year = todayBusinessDate().slice(0, 4);
        assert.equal(folio.invoice?.number, `INV-${year}-00001`);
        assert.equal(folio.locked, true);
        assert.equal(folio.totals.subtotal, "15300.00");
        await assert.rejects(
            () =>
                postCharge(org.id, r.id, user.id, {
                    category: "OTHER",
                    description: "x",
                    quantity: 1,
                    unitPrice: "1",
                }),
            is(409),
            "charges are locked after the invoice",
        );
        const laundryId = folio.charges.find((c) => c.description === "Laundry")!.id;
        await assert.rejects(() => voidCharge(org.id, r.id, laundryId, user.id, "x"), is(409));
        await assert.rejects(
            () => issueInvoice(org.id, r.id, user.id),
            is(409),
            "one invoice per stay",
        );
        await assert.rejects(
            () => updateReservation(org.id, r.id, { checkOutDate: "2020-03-05" }),
            is(409),
            "dates can't change after the invoice",
        );
        assert.ok(
            (await updateReservation(org.id, r.id, { notes: "VIP" })).id,
            "notes still editable",
        );
        console.log("✓ invoice: after check-in only, numbered, locks charges and stay dates");

        // Snapshot: changing rates later doesn't change the invoice.
        const invoiceTotal = folio.totals.total;
        await updateHotelSettings(org.id, { vatRate: "0", serviceChargeRate: "0" });
        assert.equal((await getFolio(org.id, r.id)).totals.total, invoiceTotal);
        await updateHotelSettings(org.id, { vatRate: "15", serviceChargeRate: "10" });
        folio = await recordPayment(org.id, r.id, user.id, {
            type: "PAYMENT",
            method: "CASH",
            amount: folio.totals.balance,
        });
        assert.equal(folio.totals.balance, "0.00", "payments still settle an invoiced folio");
        console.log("✓ invoice snapshots rates/lines; payments still settle it");

        const detail = await getInvoice(org.id, folio.invoice!.id);
        assert.equal(detail.lines.length, 2, "room + laundry (voided tea excluded)");
        assert.equal(detail.hotel.vatRegistrationNo, "000123456-0101");
        assert.equal(detail.payments.length, 2, "voided refund left off the printed invoice");
        assert.equal(detail.totals.balance, "0.00");
        const listed = (await listInvoices(org.id)).find((i) => i.id === detail.id);
        assert.equal(listed?.balance, "0.00");
        await assert.rejects(() => getInvoice(otherOrg.id, detail.id), is(404));
        await assert.rejects(() => getFolio(otherOrg.id, r.id), is(404));
        await assert.rejects(
            () =>
                postCharge(otherOrg.id, r.id, user.id, {
                    category: "OTHER",
                    description: "x",
                    quantity: 1,
                    unitPrice: "1",
                }),
            is(404),
        );
        console.log("✓ invoice detail/list correct; tenant isolation holds");

        // --- 7. Concurrent issues get distinct, gap-free numbers ---
        const [c1, c2] = await Promise.all([
            stay("2020-04-01", "2020-04-02"),
            stay("2020-04-01", "2020-04-02"),
        ]);
        for (const c of [c1, c2]) {
            await confirmReservation(org.id, c.id);
            await checkInReservation(org.id, c.id);
        }
        const issued = await Promise.all([c1, c2].map((c) => issueInvoice(org.id, c.id, user.id)));
        assert.deepEqual(issued.map((f) => f.invoice!.number).sort(), [
            `INV-${year}-00002`,
            `INV-${year}-00003`,
        ]);
        console.log("✓ concurrent invoice issue yields distinct sequential numbers");

        // --- 8. Cancelled stay: no room charge; only a fee can be invoiced ---
        const cancelled = await stay("2020-05-01", "2020-05-03");
        await cancelReservation(org.id, cancelled.id);
        folio = await getFolio(org.id, cancelled.id);
        assert.equal(folio.roomCharges[0]!.amount, "0.00");
        await assert.rejects(
            () => issueInvoice(org.id, cancelled.id, user.id),
            is(409),
            "nothing to invoice",
        );
        await postCharge(org.id, cancelled.id, user.id, {
            category: "OTHER",
            description: "Cancellation fee",
            quantity: 1,
            unitPrice: "1000",
        });
        folio = await issueInvoice(org.id, cancelled.id, user.id);
        assert.equal(folio.totals.subtotal, "1000.00");
        console.log("✓ cancelled stays bill no nights; a posted fee can be invoiced");

        // --- 9. Role gates ---
        const canBill = requireBillingWrite;
        const canVoid = requireBillingVoid;
        const tenant = (role: TenantRole) => ({ mode: "TENANT" as const, role });
        const platform = { mode: "PLATFORM_VIEW" as const, role: "SUPER_ADMIN" as const };
        assert.equal(runGate(canBill, tenant("RECEPTIONIST")), null);
        assert.equal(runGate(canBill, tenant("ACCOUNTANT")), null);
        assert.ok(is(403)(runGate(canBill, tenant("HOUSEKEEPER"))));
        assert.ok(is(403)(runGate(canVoid, tenant("RECEPTIONIST"))), "receptionist can't void");
        assert.equal(runGate(canVoid, tenant("MANAGER")), null);
        assert.ok(is(403)(runGate(requireBillingRead, tenant("MAINTENANCE"))));
        assert.equal(runGate(requireBillingRead, platform), null, "platform view may read");
        assert.ok(is(403)(runGate(canBill, platform)), "platform view may not write");
        console.log(
            "✓ role gates: front desk bills, supervisors/finance void, housekeeping can't read",
        );

        // --- 10. Money input + DB constraints ---
        assert.equal(moneySchema.safeParse("10.123").success, false);
        assert.equal(moneySchema.safeParse(0.1 + 0.2).success, false, "float noise is rejected");
        assert.equal(moneySchema.safeParse("1500.5").success, true);
        await assert.rejects(
            () =>
                prisma.folioCharge.create({
                    data: {
                        organizationId: org.id,
                        reservationId: r.id,
                        category: "OTHER",
                        description: "bad",
                        quantity: 2,
                        unitPrice: "10",
                        amount: "25",
                        serviceDate: new Date(),
                        postedById: user.id,
                    },
                }),
            (err: unknown) => JSON.stringify(err).includes("folio_charge_amount_matches"),
        );
        await assert.rejects(
            () =>
                prisma.payment.create({
                    data: {
                        organizationId: org.id,
                        reservationId: r.id,
                        type: "PAYMENT",
                        method: "CASH",
                        amount: "0",
                        receivedById: user.id,
                    },
                }),
            (err: unknown) => JSON.stringify(err).includes("payment_amount_positive"),
        );
        console.log("✓ money input validation and DB CHECK constraints");

        // --- 11. Discounts ---
        const disc = await stay("2020-08-01", "2020-08-03"); // 2 × 5000 = 10000
        await confirmReservation(org.id, disc.id);
        await checkInReservation(org.id, disc.id);
        folio = await applyDiscount(org.id, disc.id, user.id, {
            kind: "PERCENT",
            value: "10",
            reason: "Loyal guest",
        });
        assert.equal(folio.totals.subtotal, "9000.00", "10% off the subtotal");
        assert.equal(folio.totals.serviceCharge, "900.00", "SC on the discounted subtotal");
        folio = await applyDiscount(org.id, disc.id, user.id, {
            kind: "AMOUNT",
            value: "500",
            reason: "Late check-in",
        });
        assert.equal(folio.totals.subtotal, "8500.00");
        await assert.rejects(
            () =>
                applyDiscount(org.id, disc.id, user.id, {
                    kind: "AMOUNT",
                    value: "9000",
                    reason: "too much",
                }),
            is(409),
            "a discount can't take the subtotal below zero",
        );
        await assert.rejects(
            () =>
                applyDiscount(org.id, disc.id, user.id, {
                    kind: "PERCENT",
                    value: "150",
                    reason: "x",
                }),
            is(422),
        );
        const tenPct = folio.charges.find((c) => c.category === "DISCOUNT")!;
        folio = await voidCharge(org.id, disc.id, tenPct.id, user.id, "Wrong guest");
        assert.equal(folio.totals.subtotal, "9500.00", "a voided discount stops counting");
        await assert.rejects(
            () =>
                prisma.folioCharge.create({
                    data: {
                        organizationId: org.id,
                        reservationId: disc.id,
                        category: "LAUNDRY",
                        description: "negative laundry",
                        quantity: 1,
                        unitPrice: "-10",
                        amount: "-10",
                        serviceDate: new Date(),
                        postedById: user.id,
                    },
                }),
            (err: unknown) => JSON.stringify(err).includes("folio_charge_unit_price_sign"),
            "only discounts may be negative (DB)",
        );
        console.log("✓ discounts: % and fixed, before SC/VAT, never below zero, voidable");

        // --- 12. Voiding an invoice reopens the folio; reissue gets a new number ---
        folio = await issueInvoice(org.id, disc.id, user.id);
        const firstNumber = folio.invoice!.number;
        await assert.rejects(
            () =>
                applyDiscount(org.id, disc.id, user.id, {
                    kind: "AMOUNT",
                    value: "1",
                    reason: "x",
                }),
            is(409),
            "invoiced folio is locked",
        );
        const voided = await voidInvoice(org.id, folio.invoice!.id, user.id, "Wrong discount");
        assert.equal(voided.number, firstNumber);
        await assert.rejects(
            () => voidInvoice(org.id, folio.invoice!.id, user.id, "again"),
            is(409),
        );
        await assert.rejects(
            () => emailInvoice(org.id, folio.invoice!.id, "guest@example.com"),
            is(409),
            "a void invoice isn't emailed",
        );
        folio = await getFolio(org.id, disc.id);
        assert.equal(folio.invoice, null, "folio reopened");
        assert.ok((await listOpenFolios(org.id)).some((f) => f.reservationId === disc.id));
        folio = await applyDiscount(org.id, disc.id, user.id, {
            kind: "AMOUNT",
            value: "500",
            reason: "Fixed",
        });
        folio = await issueInvoice(org.id, disc.id, user.id);
        assert.notEqual(folio.invoice!.number, firstNumber, "re-issued under the next number");
        const oldDetail = (await listInvoices(org.id)).find((i) => i.number === firstNumber)!;
        assert.equal(oldDetail.voided?.reason, "Wrong discount");
        assert.equal(oldDetail.balance, "0.00", "a void invoice bills nothing");
        await assert.rejects(
            () =>
                prisma.invoice.update({
                    where: { id: oldDetail.id },
                    data: { voidedAt: null, voidedById: null, voidReason: null },
                }),
            (err: unknown) => JSON.stringify(err).includes("invoice_one_active_per_reservation"),
            "DB allows one active invoice per stay",
        );
        console.log("✓ void invoice: keeps its number, reopens folio, next invoice renumbered");

        // --- 13. Receipts ---
        folio = await recordPayment(org.id, disc.id, user.id, {
            type: "PAYMENT",
            method: "BKASH",
            amount: "1000",
            reference: "TRX1",
        });
        const p1 = latest(folio.payments);
        folio = await recordPayment(org.id, disc.id, user.id, {
            type: "PAYMENT",
            method: "CASH",
            amount: "1000",
        });
        const p2 = latest(folio.payments);
        assert.match(p1.receiptNumber ?? "", /^RCT-\d{4}-\d{5}$/);
        assert.equal(
            Number(p2.receiptNumber!.slice(-5)),
            Number(p1.receiptNumber!.slice(-5)) + 1,
            "receipt numbers are sequential",
        );
        const receipt = await getReceipt(org.id, p1.id);
        assert.equal(receipt.receiptNumber, p1.receiptNumber);
        assert.equal(receipt.amount, "1000.00");
        assert.equal(receipt.folioBalance, folio.totals.balance);
        await assert.rejects(() => getReceipt(otherOrg.id, p1.id), is(404));
        console.log("✓ receipts: sequential numbers per hotel, printable detail, tenant isolated");

        console.log("\nAll billing checks passed.");
    } finally {
        await prisma.invoice.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.payment.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.folioCharge.deleteMany({ where: { organizationId: { in: orgIds } } });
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
