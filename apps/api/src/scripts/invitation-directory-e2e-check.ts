// Runnable self-check for the tenant Invitation Directory
// (GET /api/staff/invitations → listStaffInvitations): type/tenant scoping,
// search, every status filter (including the lazy-expiry rule), pagination,
// field shape (no token/tokenHash leak), and that the route stays read-only.
// Fixtures Invitation rows directly via prisma (no real email sends —
// creation/acceptance mechanics are already covered by
// staff-e2e-check.ts). Creates its own temporary organizations/users/
// invitations and deletes them all on exit. Run with:
//   npm run check:invitation-directory
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { prisma } from "../lib/prisma.js";
import { listStaffInvitations } from "../modules/staff/staff.service.js";
import { staffInvitationListQuerySchema } from "../modules/staff/staff.schema.js";
import { staffRoutes } from "../modules/staff/staff.routes.js";

interface RouterLayer {
    route?: { path: string; methods: Record<string, boolean> };
}

function hashToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
}

async function createUser(
    name: string,
    email: string,
): Promise<{ id: string; name: string; email: string }> {
    return prisma.user.create({
        data: { id: randomUUID(), name, email, emailVerified: true },
        select: { id: true, name: true, email: true },
    });
}

async function main() {
    const suffix = Date.now().toString(36);
    const orgA = await prisma.organization.create({
        data: {
            name: `Invite Directory E2E Org A ${suffix}`,
            slug: `invite-dir-e2e-org-a-${suffix}`,
            city: "Dhaka",
            address: "Test address",
        },
    });
    const orgB = await prisma.organization.create({
        data: {
            name: `Invite Directory E2E Org B ${suffix}`,
            slug: `invite-dir-e2e-org-b-${suffix}`,
            city: "Dhaka",
            address: "Test address",
        },
    });

    const userIds: string[] = [];

    try {
        const ownerA = await createUser("Karim Owner", `dir.karim.${suffix}@example.com`);
        const adminA = await createUser("Nadia Admin", `dir.nadia.${suffix}@example.com`);
        const ownerB = await createUser("Cross Owner", `dir.cross.${suffix}@example.com`);
        userIds.push(ownerA.id, adminA.id, ownerB.id);

        function fixtureInvitation(overrides: {
            emailLocal: string;
            organizationId?: string | null;
            role?: "MANAGER" | "RECEPTIONIST" | "HOUSEKEEPER" | "ACCOUNTANT" | "MAINTENANCE" | null;
            type: "TENANT_MEMBER" | "PLATFORM_OWNER" | "LEGACY";
            status: "PENDING" | "ACCEPTED" | "EXPIRED" | "REVOKED";
            invitedBy?: string | null;
            expiresInMs: number;
            acceptedAt?: Date | null;
        }) {
            const token = `${overrides.emailLocal}-${suffix}`;
            const email = `${overrides.emailLocal}.${suffix}@example.com`;
            return prisma.invitation.create({
                data: {
                    email,
                    tokenHash: hashToken(token),
                    type: overrides.type,
                    status: overrides.status,
                    organizationId: overrides.organizationId ?? null,
                    role: overrides.role ?? null,
                    invitedBy: overrides.invitedBy ?? null,
                    expiresAt: new Date(Date.now() + overrides.expiresInMs),
                    acceptedAt: overrides.acceptedAt ?? null,
                },
            });
        }

        // --- Fixtures for org A: one of each status, plus a lazily-expired
        // PENDING row (status still PENDING in the DB, but past expiresAt —
        // this is the exact case the EXPIRED filter/display rule covers). ---
        const pendingInv = await fixtureInvitation({
            emailLocal: "dir.pending",
            organizationId: orgA.id,
            role: "RECEPTIONIST",
            type: "TENANT_MEMBER",
            status: "PENDING",
            invitedBy: ownerA.id,
            expiresInMs: 48 * 60 * 60 * 1000,
        });
        const acceptedInv = await fixtureInvitation({
            emailLocal: "dir.accepted",
            organizationId: orgA.id,
            role: "MANAGER",
            type: "TENANT_MEMBER",
            status: "ACCEPTED",
            invitedBy: adminA.id,
            expiresInMs: 48 * 60 * 60 * 1000,
            acceptedAt: new Date(),
        });
        const explicitlyExpiredInv = await fixtureInvitation({
            emailLocal: "dir.expired",
            organizationId: orgA.id,
            role: "HOUSEKEEPER",
            type: "TENANT_MEMBER",
            status: "EXPIRED",
            invitedBy: ownerA.id,
            expiresInMs: -1000,
        });
        const revokedInv = await fixtureInvitation({
            emailLocal: "dir.revoked",
            organizationId: orgA.id,
            role: "ACCOUNTANT",
            type: "TENANT_MEMBER",
            status: "REVOKED",
            invitedBy: ownerA.id,
            expiresInMs: 48 * 60 * 60 * 1000,
        });
        const lazilyExpiredInv = await fixtureInvitation({
            emailLocal: "dir.lazy",
            organizationId: orgA.id,
            role: "MAINTENANCE",
            type: "TENANT_MEMBER",
            status: "PENDING", // never flipped by validateInvitation
            invitedBy: adminA.id,
            expiresInMs: -60 * 60 * 1000, // an hour in the past
        });

        // --- Fixtures that must NEVER appear in org A's directory. ---
        const platformOwnerInv = await fixtureInvitation({
            emailLocal: "dir.platformowner",
            organizationId: null,
            role: null,
            type: "PLATFORM_OWNER",
            status: "PENDING",
            invitedBy: ownerA.id,
            expiresInMs: 48 * 60 * 60 * 1000,
        });
        const legacyInv = await fixtureInvitation({
            emailLocal: "dir.legacy",
            organizationId: null,
            role: null,
            type: "LEGACY",
            status: "PENDING",
            expiresInMs: 48 * 60 * 60 * 1000,
        });
        const orgBInv = await fixtureInvitation({
            emailLocal: "dir.orgb",
            organizationId: orgB.id,
            role: "MANAGER",
            type: "TENANT_MEMBER",
            status: "PENDING",
            invitedBy: ownerB.id,
            expiresInMs: 48 * 60 * 60 * 1000,
        });
        void platformOwnerInv;
        void legacyInv;
        void orgBInv;

        // --- 1, 2, 3, 4. List works; only TENANT_MEMBER for this org; no
        // PLATFORM_OWNER/LEGACY, no other org's invitations. ---
        const all = await listStaffInvitations(orgA.id, staffInvitationListQuerySchema.parse({}));
        assert.equal(
            all.data.length,
            5,
            "org A must see exactly its own 5 TENANT_MEMBER invitations",
        );
        assert.ok(
            all.data.every((i) => i.type === "TENANT_MEMBER"),
            "every returned row must be TENANT_MEMBER",
        );
        const returnedIds = new Set(all.data.map((i) => i.id));
        assert.ok(
            !returnedIds.has(platformOwnerInv.id),
            "PLATFORM_OWNER invitation must not appear",
        );
        assert.ok(!returnedIds.has(legacyInv.id), "LEGACY invitation must not appear");
        assert.ok(
            !returnedIds.has(orgBInv.id),
            "org B's invitation must not appear in org A's directory",
        );
        console.log(
            "✓ tenant invitation list works, scoped to TENANT_MEMBER + this organization only",
        );

        // --- 5. Tenant isolation the other direction too. ---
        const orgBList = await listStaffInvitations(
            orgB.id,
            staffInvitationListQuerySchema.parse({}),
        );
        assert.equal(orgBList.data.length, 1);
        assert.equal(orgBList.data[0]?.id, orgBInv.id);
        console.log("✓ tenant isolation holds in both directions");

        // --- 6. Search by invited email. ---
        const byEmail = await listStaffInvitations(
            orgA.id,
            staffInvitationListQuerySchema.parse({ search: `dir.pending.${suffix}` }),
        );
        assert.equal(byEmail.data.length, 1);
        assert.equal(byEmail.data[0]?.id, pendingInv.id);
        console.log("✓ search by invited email works");

        // --- 7. Search by inviter name. ---
        const byInviterName = await listStaffInvitations(
            orgA.id,
            staffInvitationListQuerySchema.parse({ search: "Nadia Admin" }),
        );
        assert.equal(byInviterName.data.length, 2, "Nadia invited dir.accepted and dir.lazy");
        assert.ok(byInviterName.data.every((i) => i.invitedBy?.name === "Nadia Admin"));
        console.log("✓ search by inviter name works");

        // --- 8. Search by inviter email. ---
        const byInviterEmail = await listStaffInvitations(
            orgA.id,
            staffInvitationListQuerySchema.parse({ search: `dir.nadia.${suffix}` }),
        );
        assert.equal(byInviterEmail.data.length, 2);
        console.log("✓ search by inviter email works");

        const noMatch = await listStaffInvitations(
            orgA.id,
            staffInvitationListQuerySchema.parse({ search: "nobody-matches-this" }),
        );
        assert.equal(noMatch.data.length, 0);
        console.log("✓ search with no matches returns an empty list, not an error");

        // --- 9. ALL filter (explicit). ---
        const explicitAll = await listStaffInvitations(
            orgA.id,
            staffInvitationListQuerySchema.parse({ status: "ALL" }),
        );
        assert.equal(explicitAll.data.length, 5);
        console.log("✓ ALL filter works");

        // --- 10. PENDING filter — must exclude the lazily-expired row. ---
        const pendingFiltered = await listStaffInvitations(
            orgA.id,
            staffInvitationListQuerySchema.parse({ status: "PENDING" }),
        );
        assert.deepEqual(
            pendingFiltered.data.map((i) => i.id),
            [pendingInv.id],
        );
        console.log("✓ PENDING filter works and excludes lazily-expired rows");

        // --- 11. ACCEPTED filter. ---
        const acceptedFiltered = await listStaffInvitations(
            orgA.id,
            staffInvitationListQuerySchema.parse({ status: "ACCEPTED" }),
        );
        assert.deepEqual(
            acceptedFiltered.data.map((i) => i.id),
            [acceptedInv.id],
        );
        console.log("✓ ACCEPTED filter works");

        // --- 12. EXPIRED filter — must include BOTH the explicitly-EXPIRED
        // row and the lazily-expired PENDING row, displayed as EXPIRED. ---
        const expiredFiltered = await listStaffInvitations(
            orgA.id,
            staffInvitationListQuerySchema.parse({ status: "EXPIRED" }),
        );
        assert.deepEqual(
            new Set(expiredFiltered.data.map((i) => i.id)),
            new Set([explicitlyExpiredInv.id, lazilyExpiredInv.id]),
            "EXPIRED filter must include both the DB-flipped row and the lazily-expired PENDING row",
        );
        assert.ok(
            expiredFiltered.data.every((i) => i.status === "EXPIRED"),
            "every row in the EXPIRED filter must display status EXPIRED, even if still PENDING in the DB",
        );
        console.log(
            "✓ EXPIRED filter works (DB-flipped + lazily-expired PENDING rows, both displayed as EXPIRED)",
        );

        // --- 13. REVOKED filter. ---
        const revokedFiltered = await listStaffInvitations(
            orgA.id,
            staffInvitationListQuerySchema.parse({ status: "REVOKED" }),
        );
        assert.deepEqual(
            revokedFiltered.data.map((i) => i.id),
            [revokedInv.id],
        );
        console.log("✓ REVOKED filter works");

        // --- 14 & 15. Pagination + pageSize cap. ---
        const page1 = await listStaffInvitations(
            orgA.id,
            staffInvitationListQuerySchema.parse({ page: 1, pageSize: 2 }),
        );
        assert.equal(page1.data.length, 2);
        assert.equal(page1.pagination.total, 5);
        assert.equal(page1.pagination.totalPages, 3);
        const page2 = await listStaffInvitations(
            orgA.id,
            staffInvitationListQuerySchema.parse({ page: 2, pageSize: 2 }),
        );
        assert.equal(page2.data.length, 2);
        assert.notDeepEqual(
            page1.data.map((i) => i.id),
            page2.data.map((i) => i.id),
        );
        const maxPageSize = staffInvitationListQuerySchema.safeParse({ pageSize: 1000 });
        assert.equal(maxPageSize.success, false, "pageSize must be capped, not client-controlled");
        console.log("✓ pagination works and pageSize is capped");

        // --- summary totals reflect the whole org regardless of the current
        // page/filter (server-provided, not derived from one loaded page). ---
        assert.deepEqual(page1.summary, { pending: 1, accepted: 1, expired: 2, revoked: 1 });
        console.log("✓ summary totals are server-provided and filter/page independent");

        // --- 16. "Detail" — the Directory has no separate detail endpoint by
        // design (the frontend dialog reuses the already-fetched row); verify
        // the list item itself carries every field the detail view needs. ---
        const detailItem = all.data.find((i) => i.id === acceptedInv.id);
        assert.ok(detailItem);
        assert.equal(detailItem.email, `dir.accepted.${suffix}@example.com`);
        assert.equal(detailItem.role, "MANAGER");
        assert.equal(detailItem.status, "ACCEPTED");
        assert.equal(detailItem.invitedBy?.id, adminA.id);
        assert.ok(detailItem.createdAt);
        assert.ok(detailItem.expiresAt);
        assert.ok(detailItem.acceptedAt, "an ACCEPTED invitation must expose acceptedAt");
        const pendingDetailItem = all.data.find((i) => i.id === pendingInv.id);
        assert.equal(
            pendingDetailItem?.acceptedAt,
            null,
            "a non-accepted invitation must not fake acceptedAt",
        );
        console.log(
            "✓ invitation detail fields are complete (list item doubles as detail — no fake acceptedAt)",
        );

        // --- 17 & 18. tokenHash / raw token never returned. ---
        const rawKeys = new Set(Object.keys(detailItem as unknown as Record<string, unknown>));
        assert.ok(!rawKeys.has("tokenHash"), "tokenHash must never be part of the API shape");
        assert.ok(!rawKeys.has("token"), "raw token must never be part of the API shape");
        console.log("✓ tokenHash and raw token are never exposed");

        // --- 19. PLATFORM_VIEW can read the viewed organization's
        // invitations — same resolved-organizationId model as every other
        // tenant-scoped module (requireTenantContext resolves PLATFORM_VIEW
        // before the service ever runs). ---
        const platformViewRead = await listStaffInvitations(
            orgA.id,
            staffInvitationListQuerySchema.parse({}),
        );
        assert.equal(platformViewRead.data.length, 5);
        console.log("✓ platform-view-equivalent read (resolved organizationId) works");

        // --- 20. No mutation route exists for "/invitations" other than the
        // OWNER/ADMIN-gated POST (send) — no PATCH/PUT/DELETE anywhere. ---
        const invitationRouteMethods = new Set<string>();
        for (const layer of staffRoutes.stack as RouterLayer[]) {
            if (!layer.route || layer.route.path !== "/invitations") continue;
            for (const method of Object.keys(layer.route.methods))
                invitationRouteMethods.add(method);
        }
        assert.deepEqual(
            [...invitationRouteMethods].sort(),
            ["get", "post"],
            "/invitations must only ever be GET (list, read-only) and POST (send, OWNER/ADMIN-gated) — no edit/revoke/delete",
        );
        console.log("✓ no invitation mutation endpoint (edit/revoke/delete) exists yet");

        console.log("\nAll invitation-directory checks passed.");
    } finally {
        const orgIds = [orgA.id, orgB.id];
        await prisma.invitation.deleteMany({
            where: {
                OR: [
                    { organizationId: { in: orgIds } },
                    { email: { contains: `.${suffix}@example.com` } },
                ],
            },
        });
        await prisma.organization.deleteMany({ where: { id: { in: orgIds } } });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
}

main()
    .catch((err) => {
        console.error(err);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
        // Importing staff.routes.ts (for the route-shape check above)
        // transitively imports the shared better-auth instance, which opens
        // a persistent Redis connection at module load time — see the
        // identical note in guest-e2e-check.ts / staff-e2e-check.ts.
        process.exit(process.exitCode ?? 0);
    });
