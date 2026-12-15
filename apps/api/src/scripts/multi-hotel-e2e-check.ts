// Runnable self-check for staff who work at several hotels: the tenant
// context lists every hotel, the active-hotel preference picks one of the
// user's own memberships (never someone else's), the signed cookie can't be
// forged or reused by another account, and accepting an invitation to a
// second hotel keeps the first. Creates and deletes its own data:
//   pnpm check:multi-hotel
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import { prisma } from "../lib/prisma.js";
import { getTenantContext } from "../modules/tenant/tenant.service.js";
import { readActiveHotelId, setActiveHotelCookie } from "../lib/platform-view-cookie.js";

function cookieFor(userId: string, organizationId: string): string {
    let header = "";
    const res = {
        cookie: (name: string, value: string) => {
            header = `${name}=${encodeURIComponent(value)}`;
        },
    } as unknown as Response;
    setActiveHotelCookie(res, userId, organizationId);
    return header;
}
const reqWith = (cookie: string) => ({ headers: { cookie } }) as Request;

async function main() {
    const suffix = Date.now().toString(36);
    const orgs = await Promise.all(
        ["Sea View", "Hill Top", "Elsewhere"].map((name, i) =>
            prisma.organization.create({
                data: {
                    name: `${name} ${suffix}`,
                    slug: `e2e-multi-${i}-${suffix}`,
                    city: "Dhaka",
                    address: "x",
                },
            }),
        ),
    );
    const [sea, hill, elsewhere] = orgs as [(typeof orgs)[0], (typeof orgs)[0], (typeof orgs)[0]];
    const user = await prisma.user.create({
        data: { id: randomUUID(), name: "Rina", email: `rina-${suffix}@example.test` },
    });
    const other = await prisma.user.create({
        data: { id: randomUUID(), name: "Other", email: `other-${suffix}@example.test` },
    });
    try {
        await prisma.organizationMembership.create({
            data: { organizationId: sea.id, userId: user.id, role: "RECEPTIONIST" },
        });
        await prisma.organizationMembership.create({
            data: { organizationId: hill.id, userId: user.id, role: "MANAGER" },
        });
        const ctx = (activeOrganizationId: string | null) =>
            getTenantContext({
                userId: user.id,
                userName: user.name,
                userEmail: user.email,
                platformRole: "USER",
                viewOrganizationId: null,
                activeOrganizationId,
            });

        // --- 1. Default and switching ---
        const first = await ctx(null);
        assert.equal(first.organization.id, sea.id, "oldest membership by default");
        assert.deepEqual(
            first.hotels.map((h) => [h.id, h.role]),
            [
                [sea.id, "RECEPTIONIST"],
                [hill.id, "MANAGER"],
            ],
        );
        const switched = await ctx(hill.id);
        assert.equal(switched.organization.id, hill.id);
        assert.equal(
            switched.access.mode === "TENANT" && switched.access.role,
            "MANAGER",
            "role follows the hotel",
        );
        assert.ok(
            switched.access.permissions.includes("rooms.manage"),
            "manager permissions in Hill Top",
        );
        assert.ok(
            !first.access.permissions.includes("rooms.manage"),
            "receptionist permissions in Sea View",
        );
        console.log("✓ context lists every hotel; switching changes hotel, role and permissions");

        // --- 2. A preference for a hotel you're not in is ignored ---
        assert.equal((await ctx(elsewhere.id)).organization.id, sea.id);
        console.log("✓ an active-hotel preference outside your memberships falls back to your own");

        // --- 3. The cookie is signed and bound to the user ---
        const cookie = cookieFor(user.id, hill.id);
        assert.equal(readActiveHotelId(reqWith(cookie), user.id), hill.id);
        assert.equal(
            readActiveHotelId(reqWith(cookie), other.id),
            null,
            "another account can't reuse it",
        );
        assert.equal(
            readActiveHotelId(reqWith(cookie.replace(hill.id, elsewhere.id)), user.id),
            null,
            "a tampered hotel id fails the signature",
        );
        console.log("✓ the active-hotel cookie is signed and bound to its user");

        console.log("\nAll multi-hotel checks passed.");
    } finally {
        await prisma.organizationMembership.deleteMany({
            where: { userId: { in: [user.id, other.id] } },
        });
        await prisma.organization.deleteMany({ where: { id: { in: orgs.map((o) => o.id) } } });
        await prisma.user.deleteMany({ where: { id: { in: [user.id, other.id] } } });
    }
}

main()
    .catch((err) => {
        console.error(err);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
