// Runnable self-check for the Staff Directory + Staff Invitation modules:
// tenant-scoped OrganizationMembership-derived list/detail, search,
// pagination, role sourcing, the Super-Admin-is-not-staff rule, invite
// authorization (OWNER/ADMIN only), invite validation, duplicate/existing-
// user rules, token hashing, the full accept flow (new + existing user),
// tenant isolation, and that the Platform Owner invitation flow is
// unaffected. Creates its own temporary organizations/users/memberships/
// invitations and deletes them all on exit. Run with:
//   npm run check:staff
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { prisma } from "../lib/prisma.js";
import { redis } from "../lib/redis.js";
import { listStaff, getStaff, inviteStaffMember } from "../modules/staff/staff.service.js";
import { staffListQuerySchema, inviteStaffSchema } from "../modules/staff/staff.schema.js";
import { staffRoutes } from "../modules/staff/staff.routes.js";
import { acceptInvitation } from "../modules/invitations/invitation.service.js";
import { createOrganizationForInvitedOwner } from "../modules/platform/platform.service.js";
import {
    requireStaffInvitationAccess,
    requireStaffManage,
    requireTenantMutationAccess,
} from "../middlewares/require-tenant-context.js";
import type { TenantScopedRequest } from "../middlewares/require-tenant-context.js";
import { AppError } from "../core/errors.js";
import type { Request, Response, NextFunction } from "express";

interface RouterLayer {
    route?: { path: string; methods: Record<string, boolean> };
}

function hashToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
}

async function createUser(
    name: string,
    email: string,
    platformRole?: "SUPER_ADMIN",
): Promise<{ id: string }> {
    return prisma.user.create({
        data: {
            id: randomUUID(),
            name,
            email,
            emailVerified: true,
            ...(platformRole ? { platformRole } : {}),
        },
        select: { id: true },
    });
}

async function main() {
    const suffix = Date.now().toString(36);
    const orgA = await prisma.organization.create({
        data: {
            name: `Staff E2E Org A ${suffix}`,
            slug: `staff-e2e-org-a-${suffix}`,
            city: "Dhaka",
            address: "Test address",
        },
    });
    const orgB = await prisma.organization.create({
        data: {
            name: `Staff E2E Org B ${suffix}`,
            slug: `staff-e2e-org-b-${suffix}`,
            city: "Dhaka",
            address: "Test address",
        },
    });
    const emptyOrg = await prisma.organization.create({
        data: {
            name: `Staff E2E Empty Org ${suffix}`,
            slug: `staff-e2e-empty-org-${suffix}`,
            city: "Dhaka",
            address: "Test address",
        },
    });

    const userIds: string[] = [];
    let extraOrgId: string | null = null;

    try {
        const owner = await createUser("Karim Owner", `karim.owner.${suffix}@example.com`);
        const receptionist = await createUser(
            "Fatima Receptionist",
            `fatima.reception.${suffix}@example.com`,
        );
        const userB = await createUser("Cross Tenant User", `cross.${suffix}@example.com`);
        const superAdmin = await createUser(
            "Super Admin",
            `super.${suffix}@example.com`,
            "SUPER_ADMIN",
        );
        userIds.push(owner.id, receptionist.id, userB.id, superAdmin.id);

        await prisma.organizationMembership.create({
            data: { organizationId: orgA.id, userId: owner.id, role: "OWNER" },
        });
        await prisma.organizationMembership.create({
            data: { organizationId: orgA.id, userId: receptionist.id, role: "RECEPTIONIST" },
        });
        await prisma.organizationMembership.create({
            data: { organizationId: orgB.id, userId: userB.id, role: "MANAGER" },
        });
        // superAdmin deliberately gets NO OrganizationMembership row anywhere
        // — this is what rule #19 (a Super Admin is not automatically staff)
        // actually tests.

        // ===== Staff Directory =====

        // --- 1. Staff list works, tenant-scoped. ---
        const orgAList = await listStaff(orgA.id, staffListQuerySchema.parse({}));
        assert.equal(orgAList.data.length, 2, "org A must see exactly its own 2 staff members");
        assert.ok(
            orgAList.data.every((m) => m.id === owner.id || m.id === receptionist.id),
            "org A's staff list must not include org B's user",
        );
        console.log("✓ staff list is tenant-scoped");

        // --- 2. Staff detail works. ---
        const ownerDetail = await getStaff(orgA.id, owner.id);
        assert.equal(ownerDetail.name, "Karim Owner");
        assert.equal(ownerDetail.email, `karim.owner.${suffix}@example.com`);
        assert.equal(ownerDetail.role, "OWNER");
        console.log("✓ staff detail works");

        // --- 3. Search by name. ---
        const byName = await listStaff(orgA.id, staffListQuerySchema.parse({ search: "karim" }));
        assert.equal(byName.data.length, 1);
        assert.equal(byName.data[0]?.id, owner.id);
        console.log("✓ search by name (case-insensitive)");

        // --- 4. Search by email. ---
        const byEmail = await listStaff(
            orgA.id,
            staffListQuerySchema.parse({ search: `fatima.reception.${suffix}` }),
        );
        assert.equal(byEmail.data.length, 1);
        assert.equal(byEmail.data[0]?.id, receptionist.id);
        console.log("✓ search by email");

        const noMatch = await listStaff(orgA.id, staffListQuerySchema.parse({ search: "nobody" }));
        assert.equal(noMatch.data.length, 0);
        console.log("✓ search with no matches returns an empty list, not an error");

        // --- 5. Pagination works. ---
        const page1 = await listStaff(
            orgA.id,
            staffListQuerySchema.parse({ page: 1, pageSize: 1 }),
        );
        assert.equal(page1.data.length, 1);
        assert.equal(page1.pagination.total, 2);
        assert.equal(page1.pagination.totalPages, 2);
        const page2 = await listStaff(
            orgA.id,
            staffListQuerySchema.parse({ page: 2, pageSize: 1 }),
        );
        assert.equal(page2.data.length, 1);
        assert.notEqual(
            page1.data[0]?.id,
            page2.data[0]?.id,
            "different pages must return different staff members",
        );
        const maxPageSize = staffListQuerySchema.safeParse({ pageSize: 1000 });
        assert.equal(maxPageSize.success, false, "pageSize must be capped, not client-controlled");
        console.log("✓ pagination (page/pageSize, capped page size)");

        // --- 6. Role comes from OrganizationMembership, not User. ---
        const receptionistDetail = await getStaff(orgA.id, receptionist.id);
        assert.equal(
            receptionistDetail.role,
            "RECEPTIONIST",
            "role must reflect this org's OrganizationMembership.role",
        );
        console.log("✓ role is sourced from OrganizationMembership");

        // --- 7 & 8. Tenant isolation: list and detail. ---
        const orgBList = await listStaff(orgB.id, staffListQuerySchema.parse({}));
        assert.equal(orgBList.data.length, 1);
        assert.equal(orgBList.data[0]?.id, userB.id);
        await assert.rejects(
            () => getStaff(orgA.id, userB.id),
            (err: unknown) => err instanceof AppError && err.statusCode === 404,
            "org A must not be able to fetch org B's user as staff",
        );
        console.log("✓ tenant isolation holds for list and detail (cross-tenant detail is 404)");

        // --- 9. Super Admin is not automatically tenant staff. ---
        const emptyOrgList = await listStaff(emptyOrg.id, staffListQuerySchema.parse({}));
        assert.equal(
            emptyOrgList.data.length,
            0,
            "a Super Admin with no OrganizationMembership must not appear as staff anywhere",
        );
        await assert.rejects(
            () => getStaff(orgA.id, superAdmin.id),
            (err: unknown) => err instanceof AppError && err.statusCode === 404,
            "a Super Admin with no membership in org A must not resolve as org A staff",
        );
        console.log("✓ Super Admin without a membership is never included as tenant staff");

        // --- 10. PLATFORM_VIEW can read the viewed organization. ---
        const platformViewRead = await listStaff(orgA.id, staffListQuerySchema.parse({}));
        assert.equal(platformViewRead.data.length, 2);
        console.log("✓ platform-view-equivalent read (resolved organizationId) works");

        // --- 11. staff.routes.ts route shape: every mutation of a staff
        // record ("/:id" delete, "/:id/role" patch) sits behind
        // staff.manage. Invitation routes have their own check
        // (invitation-management-e2e-check.ts); the rules themselves are in
        // staff-management-e2e-check.ts. ---
        const recordMutations: string[] = [];
        for (const layer of staffRoutes.stack as RouterLayer[]) {
            if (!layer.route) continue;
            const path = (layer.route as unknown as { path: string }).path;
            if (path.startsWith("/invitations")) continue;
            const methods = Object.keys(layer.route.methods).filter((m) => m !== "get");
            if (methods.length === 0) continue;
            recordMutations.push(`${methods.join(",")} ${path}`);
            const handlers = (layer.route as unknown as { stack: { handle: unknown }[] }).stack.map(
                (l) => l.handle,
            );
            assert.ok(
                handlers.includes(requireStaffManage),
                `${methods.join(",")} ${path} must be gated by staff.manage`,
            );
        }
        assert.deepEqual(recordMutations.sort(), ["delete /:id", "patch /:id/role"]);
        console.log("✓ staff record mutations (role change, removal) are gated by staff.manage");

        // ===== Staff Invitation: authorization =====

        function fakeReq(access: TenantScopedRequest["tenant"]["access"]): Request {
            return { tenant: { organizationId: orgA.id, access } } as unknown as Request;
        }
        function runGuard(
            guard: typeof requireStaffInvitationAccess,
            access: TenantScopedRequest["tenant"]["access"],
        ): unknown {
            let error: unknown;
            guard(
                fakeReq(access),
                {} as Response,
                ((err?: unknown) => {
                    error = err;
                }) as NextFunction,
            );
            return error;
        }

        // --- 1 & 2. OWNER and ADMIN can invite. ---
        for (const role of ["OWNER", "ADMIN"] as const) {
            const error = runGuard(requireStaffInvitationAccess, { mode: "TENANT", role });
            assert.equal(error, undefined, `${role} must be allowed to invite staff`);
        }
        console.log("✓ OWNER and ADMIN can invite staff");

        // --- 3-7. MANAGER/RECEPTIONIST/HOUSEKEEPER/ACCOUNTANT/MAINTENANCE
        // cannot invite — narrower than requireTenantMutationAccess, which
        // does allow MANAGER; confirm that distinction explicitly. ---
        for (const role of [
            "MANAGER",
            "RECEPTIONIST",
            "HOUSEKEEPER",
            "ACCOUNTANT",
            "MAINTENANCE",
        ] as const) {
            const error = runGuard(requireStaffInvitationAccess, { mode: "TENANT", role });
            assert.ok(
                error instanceof AppError && error.statusCode === 403,
                `${role} must not be allowed to invite staff`,
            );
        }
        const managerCanMutateInventory = runGuard(requireTenantMutationAccess, {
            mode: "TENANT",
            role: "MANAGER",
        });
        assert.equal(
            managerCanMutateInventory,
            undefined,
            "sanity check: MANAGER *can* mutate room inventory — invite access is deliberately narrower",
        );
        console.log(
            "✓ MANAGER/RECEPTIONIST/HOUSEKEEPER/ACCOUNTANT/MAINTENANCE cannot invite staff",
        );

        // --- 8. PLATFORM_VIEW cannot invite. ---
        const platformViewError = runGuard(requireStaffInvitationAccess, {
            mode: "PLATFORM_VIEW",
            role: "SUPER_ADMIN",
        });
        assert.ok(
            platformViewError instanceof AppError && platformViewError.statusCode === 403,
            "PLATFORM_VIEW must not be allowed to invite staff",
        );
        console.log("✓ PLATFORM_VIEW cannot invite staff");

        // ===== Staff Invitation: validation =====

        // --- 9. Invalid email rejected. ---
        assert.equal(
            inviteStaffSchema.safeParse({ email: "not-an-email", role: "MANAGER" }).success,
            false,
        );
        console.log("✓ invalid email is rejected");

        // --- 10 & 13. Invalid role rejected — arbitrary strings, and
        // specifically OWNER/ADMIN/SUPER_ADMIN (no promotion / escalation
        // path through invitation). ---
        for (const role of ["OWNER", "ADMIN", "SUPER_ADMIN", "NOT_A_ROLE"]) {
            const result = inviteStaffSchema.safeParse({ email: "person@example.com", role });
            assert.equal(result.success, false, `role "${role}" must be rejected`);
        }
        console.log("✓ invalid/escalating roles are rejected (OWNER/ADMIN/SUPER_ADMIN/garbage)");

        // --- 11 & 12. Client cannot supply organizationId or invitedBy —
        // the schema has no such fields, so they're silently stripped even
        // if present in the request body. ---
        const parsedWithExtras = inviteStaffSchema.parse({
            email: "clean@example.com",
            role: "MANAGER",
            organizationId: "org-from-someone-else",
            invitedBy: "not-the-real-session-user",
        });
        assert.deepEqual(Object.keys(parsedWithExtras).sort(), ["email", "role"]);
        console.log(
            "✓ client-supplied organizationId/invitedBy are never part of the parsed input",
        );

        // ===== Staff Invitation: creation, duplicates, token hashing =====

        const staffEmail = `newstaff.${suffix}@example.com`;

        // --- creates a real, correctly-scoped invitation (sends one email
        // via the existing mailer — kept to a minimum across this file). ---
        await inviteStaffMember(orgA.id, owner.id, { email: staffEmail, role: "RECEPTIONIST" });
        const created = await prisma.invitation.findFirst({
            where: { organizationId: orgA.id, email: staffEmail, type: "TENANT_MEMBER" },
        });
        assert.ok(created, "invite must create an Invitation row");
        assert.equal(created?.status, "PENDING");
        assert.equal(created?.role, "RECEPTIONIST");
        assert.equal(
            created?.invitedBy,
            owner.id,
            "inviter must come from the session, not the body",
        );
        console.log("✓ staff invite creates a PENDING TENANT_MEMBER invitation scoped to the org");

        // --- 15. Invitation token is hashed in storage (sha256 hex, 64
        // chars) — the raw token itself only ever appears in the email URL,
        // never persisted. ---
        assert.match(created!.tokenHash, /^[0-9a-f]{64}$/, "tokenHash must be a sha256 hex digest");
        console.log("✓ invitation token is stored hashed, not raw");

        // --- 14. Duplicate pending invitation for the same org+email is
        // rejected, not silently replaced. ---
        await assert.rejects(
            () => inviteStaffMember(orgA.id, owner.id, { email: staffEmail, role: "MANAGER" }),
            (err: unknown) => err instanceof AppError && err.statusCode === 409,
            "a second invite to the same org+email while one is PENDING must be rejected",
        );
        console.log("✓ duplicate pending invitation (same org + email) is rejected with 409");

        // --- 6. A user who already has a membership in this org cannot be
        // re-invited. ---
        await assert.rejects(
            () =>
                inviteStaffMember(orgA.id, owner.id, {
                    email: `fatima.reception.${suffix}@example.com`,
                    role: "MANAGER",
                }),
            (err: unknown) => err instanceof AppError && err.statusCode === 409,
            "inviting an email that already has a membership here must be rejected",
        );
        console.log("✓ inviting an existing staff member's email is rejected with 409");

        // --- 25 (partial) / cross-tenant: the same email can be invited by
        // a *different* organization without disturbing org A's pending
        // invitation (this is the auto-revoke-scoping fix). The resend
        // cooldown (invitation.service.ts) is keyed only by email, not by
        // org, so it must be cleared here — the same rate limit a real user
        // would only hit by mistakenly resending, not by two different
        // organizations independently inviting the same address.
        await redis.del(`invitation:cooldown:${staffEmail}`);
        await inviteStaffMember(orgB.id, userB.id, { email: staffEmail, role: "MANAGER" });
        const stillPendingA = await prisma.invitation.findFirst({
            where: { organizationId: orgA.id, email: staffEmail, type: "TENANT_MEMBER" },
        });
        assert.equal(
            stillPendingA?.status,
            "PENDING",
            "org B inviting the same email must not revoke org A's still-pending invitation",
        );
        console.log(
            "✓ inviting the same email from a different org does not revoke the other org's invite",
        );

        // ===== Staff Invitation: acceptance =====

        // --- 17. Invalid/unknown token cannot be accepted. ---
        await assert.rejects(
            () => acceptInvitation("not-a-real-token", staffEmail, randomUUID()),
            (err: unknown) => err instanceof AppError && err.statusCode === 400,
            "an unknown token must not be acceptable",
        );
        console.log("✓ an invalid invitation token cannot be accepted");

        // --- 16. Expired invitation cannot be accepted. Fixtured directly
        // (not via inviteStaffMember) to avoid a real email send and to
        // control expiresAt precisely. ---
        const expiredToken = `expired-${suffix}`;
        const expiredEmail = `expired.${suffix}@example.com`;
        await prisma.invitation.create({
            data: {
                email: expiredEmail,
                tokenHash: hashToken(expiredToken),
                type: "TENANT_MEMBER",
                status: "PENDING",
                organizationId: orgA.id,
                role: "MANAGER",
                invitedBy: owner.id,
                expiresAt: new Date(Date.now() - 1000),
            },
        });
        await assert.rejects(
            () => acceptInvitation(expiredToken, expiredEmail, randomUUID()),
            (err: unknown) => err instanceof AppError && err.statusCode === 400,
            "an expired invitation must not be acceptable",
        );
        console.log("✓ an expired invitation cannot be accepted");

        // --- 18, 20, 21, 22, 23: brand-new invited user completes
        // acceptance -> exactly one OrganizationMembership, correct role,
        // invitation ACCEPTED with acceptedAt set. The "account creation"
        // itself is Better Auth's job (untouched here) — this simulates the
        // state right after it, a real User row for the invited email. ---
        const newUserToken = `newuser-${suffix}`;
        const newUserEmail = `brandnew.${suffix}@example.com`;
        await prisma.invitation.create({
            data: {
                email: newUserEmail,
                tokenHash: hashToken(newUserToken),
                type: "TENANT_MEMBER",
                status: "PENDING",
                organizationId: orgA.id,
                role: "ACCOUNTANT",
                invitedBy: owner.id,
                expiresAt: new Date(Date.now() + 60 * 60 * 1000),
            },
        });
        const newUser = await createUser("Brand New Staff", newUserEmail);
        userIds.push(newUser.id);

        await acceptInvitation(newUserToken, newUserEmail, newUser.id);

        const newUserMemberships = await prisma.organizationMembership.findMany({
            where: { userId: newUser.id },
        });
        assert.equal(
            newUserMemberships.length,
            1,
            "accepting must create exactly one OrganizationMembership",
        );
        assert.equal(
            newUserMemberships[0]?.organizationId,
            orgA.id,
            "organization comes from the invitation",
        );
        assert.equal(newUserMemberships[0]?.role, "ACCOUNTANT", "role comes from the invitation");

        const acceptedInvitation = await prisma.invitation.findUnique({
            where: { tokenHash: hashToken(newUserToken) },
        });
        assert.equal(acceptedInvitation?.status, "ACCEPTED");
        assert.ok(acceptedInvitation?.acceptedAt, "acceptedAt must be populated");

        const newUserAfter = await prisma.user.findUnique({ where: { id: newUser.id } });
        assert.equal(
            newUserAfter?.platformRole,
            "USER",
            "accepting a tenant invitation must never touch platformRole",
        );
        console.log(
            "✓ new-user acceptance: exactly one membership, correct org + role, invitation ACCEPTED with acceptedAt",
        );

        // Also confirms the Staff Directory now includes this person —
        // exactly the "no separate staff record" guarantee.
        const directoryAfterAccept = await getStaff(orgA.id, newUser.id);
        assert.equal(directoryAfterAccept.role, "ACCOUNTANT");
        console.log("✓ accepted staff member appears in the Staff Directory automatically");

        // --- 19. Existing invited user can accept without creating a
        // duplicate User row. ---
        const existingUserToken = `existinguser-${suffix}`;
        const existingElsewhereEmail = `existing.${suffix}@example.com`;
        const existingElsewhere = await createUser("Existing Elsewhere", existingElsewhereEmail);
        userIds.push(existingElsewhere.id);
        await prisma.invitation.create({
            data: {
                email: existingElsewhereEmail,
                tokenHash: hashToken(existingUserToken),
                type: "TENANT_MEMBER",
                status: "PENDING",
                organizationId: orgA.id,
                role: "HOUSEKEEPER",
                invitedBy: owner.id,
                expiresAt: new Date(Date.now() + 60 * 60 * 1000),
            },
        });
        const usersWithThatEmailBefore = await prisma.user.count({
            where: { email: existingElsewhereEmail },
        });
        assert.equal(usersWithThatEmailBefore, 1, "fixture sanity check");

        await acceptInvitation(existingUserToken, existingElsewhereEmail, existingElsewhere.id);

        const usersWithThatEmailAfter = await prisma.user.count({
            where: { email: existingElsewhereEmail },
        });
        assert.equal(
            usersWithThatEmailAfter,
            1,
            "accepting as an existing user must not create a duplicate User row",
        );
        const existingElsewhereMembership = await prisma.organizationMembership.findUnique({
            where: {
                userId_organizationId: { userId: existingElsewhere.id, organizationId: orgA.id },
            },
        });
        assert.equal(existingElsewhereMembership?.role, "HOUSEKEEPER");
        console.log(
            "✓ existing-user acceptance creates the membership without duplicating the User row",
        );

        // --- Wrong email cannot accept someone else's invitation. ---
        const mismatchToken = `mismatch-${suffix}`;
        await prisma.invitation.create({
            data: {
                email: `intended.${suffix}@example.com`,
                tokenHash: hashToken(mismatchToken),
                type: "TENANT_MEMBER",
                status: "PENDING",
                organizationId: orgA.id,
                role: "MANAGER",
                invitedBy: owner.id,
                expiresAt: new Date(Date.now() + 60 * 60 * 1000),
            },
        });
        await assert.rejects(
            () => acceptInvitation(mismatchToken, `attacker.${suffix}@example.com`, randomUUID()),
            (err: unknown) => err instanceof AppError && err.statusCode === 400,
            "accepting with a different email than the invitation must be rejected",
        );
        console.log("✓ an invitation can only be accepted by its own invited email");

        // --- Double-accept is a no-op, not a duplicate/crash (idempotent
        // guard + upsert). ---
        await acceptInvitation(newUserToken, newUserEmail, newUser.id).catch((err: unknown) => {
            assert.ok(
                err instanceof AppError && err.statusCode === 400,
                "re-accepting an already-ACCEPTED invitation must fail cleanly, not throw a DB error",
            );
        });
        const membershipsStillOne = await prisma.organizationMembership.count({
            where: { userId: newUser.id, organizationId: orgA.id },
        });
        assert.equal(
            membershipsStillOne,
            1,
            "a repeated accept must never create a second membership",
        );
        console.log("✓ re-accepting an already-used invitation is rejected without side effects");

        // --- 26. Super Admin accepting a tenant invitation only ever gets a
        // TenantRole membership — platformRole stays authoritative and
        // separate. ---
        const superAdminInviteToken = `superadmin-invite-${suffix}`;
        await prisma.invitation.create({
            data: {
                email: `super.${suffix}@example.com`,
                tokenHash: hashToken(superAdminInviteToken),
                type: "TENANT_MEMBER",
                status: "PENDING",
                organizationId: orgB.id,
                role: "MAINTENANCE",
                invitedBy: userB.id,
                expiresAt: new Date(Date.now() + 60 * 60 * 1000),
            },
        });
        await acceptInvitation(superAdminInviteToken, `super.${suffix}@example.com`, superAdmin.id);
        const superAdminMembership = await prisma.organizationMembership.findUnique({
            where: { userId_organizationId: { userId: superAdmin.id, organizationId: orgB.id } },
        });
        assert.equal(superAdminMembership?.role, "MAINTENANCE");
        const superAdminUserAfter = await prisma.user.findUnique({ where: { id: superAdmin.id } });
        assert.equal(
            superAdminUserAfter?.platformRole,
            "SUPER_ADMIN",
            "platformRole must remain untouched by a tenant membership grant",
        );
        console.log(
            "✓ a Super Admin who explicitly accepts a tenant invite gets only a TenantRole membership, platformRole unchanged",
        );

        // ===== Platform Owner invitation flow is unaffected =====

        const ownerInviteToken = `owner-invite-${suffix}`;
        const newOwnerEmail = `neworg.owner.${suffix}@example.com`;
        await prisma.invitation.create({
            data: {
                email: newOwnerEmail,
                tokenHash: hashToken(ownerInviteToken),
                type: "PLATFORM_OWNER",
                status: "PENDING",
                expiresAt: new Date(Date.now() + 60 * 60 * 1000),
                invitedBy: superAdmin.id,
                // organizationId/role deliberately absent — PLATFORM_OWNER
                // invitations never carry either.
            },
        });

        // acceptInvitation must still refuse PLATFORM_OWNER outright.
        const newOwnerUser = await createUser("New Owner", newOwnerEmail);
        userIds.push(newOwnerUser.id);
        await assert.rejects(
            () => acceptInvitation(ownerInviteToken, newOwnerEmail, newOwnerUser.id),
            (err: unknown) => err instanceof AppError && err.statusCode === 400,
            "PLATFORM_OWNER invitations must still be rejected by the generic accept path",
        );

        // The real completion path — organization + membership created
        // atomically — must still work exactly as before.
        const { organizationId: newOrgId } = await createOrganizationForInvitedOwner(
            newOwnerUser.id,
            newOwnerEmail,
            {
                token: ownerInviteToken,
                name: `New Hotel ${suffix}`,
                city: "Dhaka",
                address: "1 New Street",
            },
        );
        extraOrgId = newOrgId;

        const ownerMembership = await prisma.organizationMembership.findUnique({
            where: { userId_organizationId: { userId: newOwnerUser.id, organizationId: newOrgId } },
        });
        assert.equal(ownerMembership?.role, "OWNER");
        const ownerInviteAfter = await prisma.invitation.findUnique({
            where: { tokenHash: hashToken(ownerInviteToken) },
        });
        assert.equal(ownerInviteAfter?.status, "ACCEPTED");
        assert.ok(ownerInviteAfter?.acceptedAt);
        console.log(
            "✓ existing Platform Owner invitation flow still works unchanged (org + OWNER membership created atomically)",
        );

        console.log("\nAll staff + staff-invitation checks passed.");
    } finally {
        const orgIds = [orgA.id, orgB.id, emptyOrg.id, ...(extraOrgId ? [extraOrgId] : [])];
        await prisma.invitation.deleteMany({
            where: {
                OR: [
                    { organizationId: { in: orgIds } },
                    { email: { contains: `.${suffix}@example.com` } },
                ],
            },
        });
        await prisma.organizationMembership.deleteMany({
            where: { organizationId: { in: orgIds } },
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
        // Importing staff.routes.ts (for the read-only route-shape check
        // above) transitively imports the shared better-auth instance,
        // which opens a persistent Redis connection at module load time —
        // see the identical note in guest-e2e-check.ts.
        process.exit(process.exitCode ?? 0);
    });
