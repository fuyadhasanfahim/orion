// Runnable self-check for the Super Admin console data: user search with
// hotel memberships, subscription status (lapsed → past due), recording a
// hotel's payment (extends from the period end, or from now if lapsed),
// MRR, and the cross-hotel activity log. Creates and deletes its own data:
//   pnpm check:platform-admin
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../lib/prisma.js";
import {
    effectiveStatus,
    getPlatformBilling,
    listPlatformActivity,
    listSubscriptions,
    listUsers,
    recordSubscriptionPayment,
    updateSubscription,
} from "../modules/platform/platform-admin.service.js";
import {
    platformActivityQuerySchema,
    updateSubscriptionSchema,
    userListQuerySchema,
} from "../modules/platform/platform.schema.js";

const DAY = 86_400_000;

async function main() {
    const suffix = Date.now().toString(36);
    const admin = await prisma.user.create({
        data: {
            id: randomUUID(),
            name: `Admin ${suffix}`,
            email: `admin-${suffix}@example.test`,
            platformRole: "SUPER_ADMIN",
        },
    });
    const owner = await prisma.user.create({
        data: {
            id: randomUUID(),
            name: `Owner Zebra ${suffix}`,
            email: `zebra-${suffix}@example.test`,
        },
    });
    const future = new Date(Date.now() + 10 * DAY);
    const lapsed = new Date(Date.now() - 2 * DAY);
    const make = (tag: string, currentPeriodEnd: Date) =>
        prisma.organization.create({
            data: {
                name: `E2E SaaS ${tag} ${suffix}`,
                slug: `e2e-saas-${tag}-${suffix}`,
                city: "Sylhet",
                address: "x",
                currentPeriodEnd,
            },
        });
    const onTime = await make("a", future);
    const late = await make("b", lapsed);
    const orgIds = [onTime.id, late.id];
    try {
        await prisma.organizationMembership.create({
            data: { organizationId: onTime.id, userId: owner.id, role: "OWNER" },
        });
        await prisma.organizationMembership.create({
            data: { organizationId: late.id, userId: owner.id, role: "MANAGER" },
        });

        // --- 1. Users ---
        const users = await listUsers(userListQuerySchema.parse({ search: `zebra ${suffix}` }));
        assert.equal(users.pagination.total, 1);
        assert.deepEqual(
            users.data[0]!.hotels.map((h) => h.role),
            ["OWNER", "MANAGER"],
        );
        console.log("✓ users: search by name/email, with every hotel and role");

        // --- 2. Status ---
        assert.equal(effectiveStatus("ACTIVE", lapsed), "PAST_DUE");
        assert.equal(effectiveStatus("TRIALING", future), "TRIALING");
        assert.equal(effectiveStatus("CANCELLED", lapsed), "CANCELLED");
        const subs = await listSubscriptions();
        const sub = (id: string) => subs.find((s) => s.organizationId === id)!;
        assert.equal(sub(onTime.id).status, "TRIALING");
        assert.equal(sub(late.id).status, "PAST_DUE");
        assert.equal(sub(onTime.id).owner?.email, owner.email);
        console.log("✓ subscriptions: a lapsed period shows as past due");

        // --- 3. Payments extend the period ---
        await updateSubscription(
            onTime.id,
            admin,
            updateSubscriptionSchema.parse({ monthlyFee: "2500" }),
        );
        const a = await recordSubscriptionPayment(onTime.id, admin, {
            amount: "5000",
            method: "BKASH",
            months: 2,
        });
        const expectedA = new Date(future);
        expectedA.setUTCMonth(expectedA.getUTCMonth() + 2);
        assert.equal(a.periodEnd, expectedA.toISOString(), "extends from the current period end");
        const before = Date.now();
        const b = await recordSubscriptionPayment(late.id, admin, {
            amount: "2500",
            method: "CASH",
            months: 1,
        });
        const start = new Date(b.periodEnd);
        start.setUTCMonth(start.getUTCMonth() - 1);
        assert.ok(
            start.getTime() >= before - 1000,
            "a lapsed hotel restarts from now, not from the old end",
        );
        const paid = await prisma.organization.findUniqueOrThrow({ where: { id: onTime.id } });
        assert.equal(paid.subscriptionStatus, "ACTIVE");
        assert.equal(paid.plan, "STARTER", "a paying trial becomes Starter");
        const billing = await getPlatformBilling();
        assert.ok(
            billing.payments.some((p) => p.organization.id === onTime.id && p.amount === "5000.00"),
        );
        assert.ok(Number(billing.summary.mrr) >= 2500);
        console.log("✓ payments extend the subscription, activate it, and count toward MRR");

        // --- 4. Activity across hotels ---
        const activity = await listPlatformActivity(
            platformActivityQuerySchema.parse({ organizationId: onTime.id }),
        );
        assert.ok(activity.data.every((r) => r.organization.id === onTime.id));
        assert.ok(
            activity.data.some(
                (r) => r.action === "subscription.payment" && r.actorName.includes("(Orion)"),
            ),
        );
        console.log(
            "✓ activity: filterable by hotel; Orion's own changes are logged in the hotel's log",
        );

        console.log("\nAll platform admin checks passed.");
    } finally {
        await prisma.subscriptionPayment.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.activityLog.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.organizationMembership.deleteMany({
            where: { organizationId: { in: orgIds } },
        });
        await prisma.organization.deleteMany({ where: { id: { in: orgIds } } });
        await prisma.user.deleteMany({ where: { id: { in: [admin.id, owner.id] } } });
    }
}

main()
    .catch((err) => {
        console.error(err);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
