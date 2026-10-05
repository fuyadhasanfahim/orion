// Runnable self-check for Level 2: manual bKash payment requests (submit,
// one pending at a time, duplicate TrxID guard, approve extends + switches
// plan, reject frees the TrxID), the Super Admin's own payment recording,
// plan room limits, the discount limit, shift cash flags and the sign-in
// lockout. Creates its own users/organizations and deletes them on exit.
// Mail is never sent (NODE_ENV=test):
//   pnpm check:subscriptions
import assert from "node:assert/strict";
import { prisma } from "../lib/prisma.js";
import { redis } from "../lib/redis.js";
import { AppError } from "../core/errors.js";
import {
    approvePaymentRequest,
    getHotelSubscription,
    rejectPaymentRequest,
    submitPaymentRequest,
    withdrawPaymentRequest,
} from "../modules/subscription/subscription.service.js";
import { submitPaymentRequestSchema } from "../modules/subscription/subscription.schema.js";
import { recordSubscriptionPayment } from "../modules/platform/platform-admin.service.js";
import { addQuickRooms } from "../modules/onboarding/onboarding.service.js";
import { createReservation } from "../modules/reservations/reservation.service.js";
import { applyDiscount } from "../modules/billing/billing.service.js";
import { closeShift, listShiftCloses } from "../modules/shifts/shift.service.js";
import {
    clearFailedSignIns,
    lockedForSeconds,
    MAX_FAILURES,
    recordFailedSignIn,
} from "../lib/login-protection.js";

const code = (c: string) => (err: unknown) => err instanceof AppError && err.code === c;
const status = (s: number) => (err: unknown) => err instanceof AppError && err.statusCode === s;

async function main() {
    const suffix = Date.now().toString(36);
    const owner = await prisma.user.create({
        data: {
            id: `sub-check-${suffix}`,
            name: "Owner",
            email: `sub-owner-${suffix}@example.test`,
        },
    });
    const admin = { id: owner.id, name: "Checker" };
    const org = await prisma.organization.create({
        data: {
            name: `E2E Subs ${suffix}`,
            slug: `e2e-subs-${suffix}`,
            city: "Dhaka",
            address: "x",
            currentPeriodEnd: new Date(Date.now() + 5 * 86_400_000),
            memberships: { create: { userId: owner.id, role: "OWNER" } },
        },
    });
    const trx = (s: string) => `E2E${suffix}${s}`.toUpperCase().slice(0, 20);
    const submit = (input: Record<string, unknown>) =>
        submitPaymentRequest(org.id, owner.id, submitPaymentRequestSchema.parse(input));

    try {
        // --- 1. Payment requests ---
        const req1 = await submit({
            plan: "STARTER",
            months: 1,
            method: "BKASH",
            amount: "1500",
            reference: ` ${trx("a")} `,
        });
        assert.equal(req1.reference, trx("a"), "TrxID stored trimmed and upper-case");
        await assert.rejects(
            submit({
                plan: "STARTER",
                months: 1,
                method: "BKASH",
                amount: "1500",
                reference: trx("b"),
            }),
            status(409),
            "only one pending request per hotel",
        );
        await withdrawPaymentRequest(org.id, req1.id, owner.id);
        const req2 = await submit({
            plan: "STARTER",
            months: 1,
            method: "BKASH",
            amount: "1500",
            reference: trx("a").toLowerCase(),
        });
        console.log("✓ submit: normalized TrxID, one pending at a time, withdraw frees the TrxID");

        const before = (await prisma.organization.findUniqueOrThrow({ where: { id: org.id } }))
            .currentPeriodEnd!;
        const { periodEnd } = await approvePaymentRequest(req2.id, admin, {});
        const after = await prisma.organization.findUniqueOrThrow({ where: { id: org.id } });
        assert.equal(after.plan, "STARTER");
        assert.equal(after.subscriptionStatus, "ACTIVE");
        assert.equal(after.monthlyFee.toFixed(0), "1500");
        assert.ok(new Date(periodEnd) > before, "extends from the current period end");
        await assert.rejects(
            approvePaymentRequest(req2.id, admin, {}),
            status(409),
            "can't approve twice",
        );
        await assert.rejects(
            submit({
                plan: "STARTER",
                months: 1,
                method: "BKASH",
                amount: "1500",
                reference: trx("a"),
            }),
            code("DUPLICATE_REFERENCE"),
            "an approved TrxID can't be reused",
        );
        await assert.rejects(
            recordSubscriptionPayment(org.id, admin, {
                amount: "1500",
                method: "BKASH",
                months: 1,
                reference: trx("a"),
            }),
            code("DUPLICATE_REFERENCE"),
            "nor recorded again by the Super Admin",
        );
        console.log(
            "✓ approve: switches plan and fee, extends the period, TrxID can't be reused anywhere",
        );

        const req3 = await submit({
            plan: "PROFESSIONAL",
            months: 12,
            method: "NAGAD",
            amount: "1",
            reference: trx("c"),
        });
        await rejectPaymentRequest(req3.id, admin, "Not on the statement");
        const view = await getHotelSubscription(org.id);
        assert.equal(view.requests.find((r) => r.id === req3.id)?.status, "REJECTED");
        await submit({
            plan: "PROFESSIONAL",
            months: 12,
            method: "NAGAD",
            amount: "35000",
            reference: trx("c"),
        });
        const manual = await recordSubscriptionPayment(org.id, admin, {
            amount: "999",
            method: "CASH",
            months: 1,
        });
        assert.ok(manual.warning, "amount mismatch is flagged");
        console.log("✓ reject frees the TrxID; manual payments warn on a wrong amount");

        // --- 2. Plan room limits (Starter: 15 rooms) ---
        await assert.rejects(
            addQuickRooms(org.id, "STARTER", {
                roomTypes: [
                    {
                        name: "Std",
                        capacity: 2,
                        basePrice: "3000",
                        roomCount: 16,
                        firstRoomNumber: 101,
                    },
                ],
            }),
            code("PLAN_LIMIT_REACHED"),
        );
        await assert.rejects(
            addQuickRooms(org.id, "STARTER", {
                roomTypes: [
                    {
                        name: "A",
                        capacity: 2,
                        basePrice: "3000",
                        roomCount: 3,
                        firstRoomNumber: 101,
                    },
                    {
                        name: "B",
                        capacity: 2,
                        basePrice: "3000",
                        roomCount: 3,
                        firstRoomNumber: 102,
                    },
                ],
            }),
            status(422),
            "overlapping number ranges are refused",
        );
        await addQuickRooms(org.id, "STARTER", {
            roomTypes: [
                { name: "Std", capacity: 2, basePrice: "5000", roomCount: 2, firstRoomNumber: 101 },
            ],
        });
        assert.equal(await prisma.room.count({ where: { organizationId: org.id } }), 2);
        console.log("✓ quick rooms: plan limit, no duplicate numbers, floors from numbers");

        // --- 3. Discount limit (default 10%) ---
        const room = await prisma.room.findFirstOrThrow({ where: { organizationId: org.id } });
        const stay = await createReservation(org.id, {
            roomId: room.id,
            guestName: "Guest",
            guestPhone: "+8801755500011",
            checkInDate: "2020-05-01",
            checkOutDate: "2020-05-03",
        });
        await assert.rejects(
            applyDiscount(
                org.id,
                stay.id,
                owner.id,
                { kind: "PERCENT", value: "20", reason: "friend" },
                false,
            ),
            code("DISCOUNT_LIMIT"),
        );
        const small = await applyDiscount(
            org.id,
            stay.id,
            owner.id,
            { kind: "AMOUNT", value: "1000", reason: "loyal" },
            false,
        );
        assert.equal(small.discountOverLimit, false, "৳1,000 of ৳10,000 is within 10%");
        const big = await applyDiscount(
            org.id,
            stay.id,
            owner.id,
            { kind: "PERCENT", value: "25", reason: "owner ok" },
            true,
        );
        assert.equal(big.discountOverLimit, true);
        console.log("✓ discounts above the limit need the override permission and are marked");

        // --- 4. Shift cash flag (default threshold ৳500) ---
        await closeShift(org.id, owner.id, { countedCash: "600" });
        await closeShift(org.id, owner.id, { countedCash: "0" });
        const closes = await listShiftCloses(org.id);
        assert.equal(closes[1]?.flagged, true, "৳600 over is flagged");
        assert.equal(closes[0]?.flagged, false, "balanced is not");
        console.log("✓ shift closes off by more than the threshold are flagged");

        // --- 5. Sign-in lockout ---
        const email = `nobody-${suffix}@example.test`;
        for (let i = 0; i < MAX_FAILURES - 1; i++) await recordFailedSignIn(email);
        assert.equal(await lockedForSeconds(email), 0, "not locked before the limit");
        await recordFailedSignIn(email);
        assert.ok((await lockedForSeconds(email)) > 0, "locked at the limit");
        // (The lock on this throwaway address expires on its own.)
        await clearFailedSignIns(email);
        console.log("✓ repeated wrong passwords lock the email");

        console.log("\nAll subscription and fraud-control checks passed.");
    } finally {
        await prisma.subscriptionPaymentRequest.deleteMany({ where: { organizationId: org.id } });
        await prisma.subscriptionPayment.deleteMany({ where: { organizationId: org.id } });
        await prisma.shiftClose.deleteMany({ where: { organizationId: org.id } });
        await prisma.folioCharge.deleteMany({ where: { organizationId: org.id } });
        await prisma.reservation.deleteMany({ where: { organizationId: org.id } });
        await prisma.guest.deleteMany({ where: { organizationId: org.id } });
        await prisma.room.deleteMany({ where: { organizationId: org.id } });
        await prisma.roomType.deleteMany({ where: { organizationId: org.id } });
        await prisma.activityLog.deleteMany({ where: { organizationId: org.id } });
        await prisma.organization.delete({ where: { id: org.id } });
        await prisma.user.delete({ where: { id: owner.id } });
    }
}

main()
    .catch((err) => {
        console.error(err);
        process.exitCode = 1;
    })
    .finally(() => Promise.all([prisma.$disconnect(), redis.quit()]));
