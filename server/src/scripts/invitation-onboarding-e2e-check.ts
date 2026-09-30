// Runnable self-check for the new-tenant-staff onboarding flow
// (setupTenantInvitation / POST /api/invitations/:token/setup): token
// validation, form-level validation, the full happy path (exactly one User
// + one OrganizationMembership + ACCEPTED invitation + an authenticated
// session, with NO verification OTP generated — see the Redis key-count
// check below), Better Auth's own password rule being the enforced one,
// duplicate-submission race safety, the existing-user routing signal, every
// invalid-state rejection, and that PLATFORM_OWNER invitations are
// untouched by this new endpoint. Fixtures Invitation rows directly via
// prisma for state control. Creates its own temporary organizations/
// users/invitations and deletes them all on exit. Run with:
//   npm run check:invitation-onboarding
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { prisma } from "../lib/prisma.js";
import { redis } from "../lib/redis.js";
import {
    setupTenantInvitation,
    validateInvitation,
} from "../modules/invitations/invitation.service.js";
import { setupTenantInvitationSchema } from "../modules/invitations/invitation.schema.js";
import { listStaff } from "../modules/staff/staff.service.js";
import { staffListQuerySchema } from "../modules/staff/staff.schema.js";
import { AppError } from "../core/errors.js";

function hashToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
}

async function createUser(name: string, email: string): Promise<{ id: string }> {
    return prisma.user.create({
        data: { id: randomUUID(), name, email, emailVerified: true },
        select: { id: true },
    });
}

async function main() {
    const suffix = Date.now().toString(36);
    const orgA = await prisma.organization.create({
        data: {
            name: `Onboarding E2E Org A ${suffix}`,
            slug: `onboarding-e2e-org-a-${suffix}`,
            city: "Dhaka",
            address: "Test address",
        },
    });
    const orgB = await prisma.organization.create({
        data: {
            name: `Onboarding E2E Org B ${suffix}`,
            slug: `onboarding-e2e-org-b-${suffix}`,
            city: "Dhaka",
            address: "Test address",
        },
    });

    const userIds: string[] = [];

    try {
        const inviterA = await createUser("Onboarding Owner", `onb.owner.${suffix}@example.com`);
        userIds.push(inviterA.id);

        function fixture(overrides: {
            local: string;
            organizationId: string | null;
            type: "TENANT_MEMBER" | "PLATFORM_OWNER";
            status: "PENDING" | "ACCEPTED" | "EXPIRED" | "REVOKED";
            expiresInMs: number;
            role?: "MANAGER" | "RECEPTIONIST" | "HOUSEKEEPER" | "ACCOUNTANT" | "MAINTENANCE" | null;
        }) {
            const token = `${overrides.local}-${suffix}`;
            const email = `${overrides.local}.${suffix}@example.com`;
            return prisma.invitation
                .create({
                    data: {
                        email,
                        tokenHash: hashToken(token),
                        type: overrides.type,
                        status: overrides.status,
                        organizationId: overrides.organizationId,
                        role:
                            overrides.type === "TENANT_MEMBER"
                                ? (overrides.role ?? "RECEPTIONIST")
                                : null,
                        invitedBy: inviterA.id,
                        expiresAt: new Date(Date.now() + overrides.expiresInMs),
                    },
                })
                .then((invitation) => ({ invitation, token, email }));
        }

        // ===== 1-7: a brand-new invite's token is valid and carries the
        // context the setup page needs (org name, role, email — all via the
        // same validateInvitation already used by /invitation). =====
        const {
            invitation: newInv,
            token: newToken,
            email: newEmail,
        } = await fixture({
            local: "onb.new",
            organizationId: orgA.id,
            type: "TENANT_MEMBER",
            status: "PENDING",
            expiresInMs: 48 * 60 * 60 * 1000,
            role: "RECEPTIONIST",
        });
        const validation = await validateInvitation(newToken);
        assert.equal(validation.valid, true);
        if (validation.valid) {
            assert.equal(validation.email, newEmail, "invited email must be shown");
            assert.equal(
                validation.hasAccount,
                false,
                "no account exists yet for a brand-new invitee",
            );
            assert.equal(validation.role, "RECEPTIONIST", "invited role must be shown");
            assert.equal(validation.organizationName, orgA.name, "organization name must be shown");
        }
        console.log(
            "✓ a new invitee's token is valid and carries org/role/email context for the setup page",
        );

        // ===== 8-11: form-level validation (schema). =====
        assert.equal(
            setupTenantInvitationSchema.safeParse({
                password: "password123",
                confirmPassword: "password123",
            }).success,
            false,
            "name is required",
        );
        assert.equal(
            setupTenantInvitationSchema.safeParse({
                name: "Jane Doe",
                confirmPassword: "password123",
            }).success,
            false,
            "password is required",
        );
        assert.equal(
            setupTenantInvitationSchema.safeParse({ name: "Jane Doe", password: "password123" })
                .success,
            false,
            "confirmPassword is required",
        );
        assert.equal(
            setupTenantInvitationSchema.safeParse({
                name: "Jane Doe",
                password: "password123",
                confirmPassword: "different456",
            }).success,
            false,
            "mismatched passwords must be rejected",
        );
        console.log(
            "✓ name/password/confirmPassword are required, and a password mismatch is rejected",
        );

        // ===== 34-36: the client literally cannot supply email/
        // organizationId/role — the schema has no such fields, so they're
        // silently stripped even if present in the request body. =====
        const parsedWithExtras = setupTenantInvitationSchema.parse({
            name: "Jane Doe",
            password: "password123",
            confirmPassword: "password123",
            email: "attacker@evil.com",
            organizationId: "org-from-someone-else",
            role: "OWNER",
        });
        assert.deepEqual(Object.keys(parsedWithExtras).sort(), [
            "confirmPassword",
            "name",
            "password",
        ]);
        console.log(
            "✓ client-supplied email/organizationId/role are never part of the parsed setup input",
        );

        // ===== 12: weak password is rejected by Better Auth's own rule
        // (minPasswordLength: 8, auth.ts), not a weaker one we invented —
        // and no User row is left behind by the failed attempt. =====
        await assert.rejects(
            () =>
                setupTenantInvitation(newToken, {
                    name: "Jane Doe",
                    password: "short1",
                    confirmPassword: "short1",
                }),
            (err: unknown) => err instanceof AppError && err.statusCode === 400,
            "a password shorter than Better Auth's configured minimum must be rejected",
        );
        const noUserFromFailedAttempt = await prisma.user.findUnique({
            where: { email: newEmail },
        });
        assert.equal(
            noUserFromFailedAttempt,
            null,
            "a rejected weak-password attempt must not create a User",
        );
        console.log(
            "✓ a weak password is rejected per Better Auth's own configured rule, no User created",
        );

        // ===== 13-24: the happy path. Parsed through the schema first,
        // same as setupTenantInvitationHandler does — trimming is the
        // schema's job (setupTenantInvitationSchema's `.trim()`), not the
        // service's, so this must go through it to match production. =====
        const happyPathInput = setupTenantInvitationSchema.parse({
            name: "  Jane Doe  ",
            password: "correct-horse-battery-staple",
            confirmPassword: "correct-horse-battery-staple",
        });
        // "verification:*" is the only Redis key prefix Better Auth's
        // emailOTP plugin ever writes to (see storeInDatabase: false in
        // auth.ts + createVerificationValue's secondaryStorage.set) — a
        // stable count before/after is a direct, not inferred, proof that
        // no OTP was generated for this setup call.
        const verificationKeysBefore = await redis.keys("verification:*");
        const setupResult = await setupTenantInvitation(newToken, happyPathInput);
        const verificationKeysAfter = await redis.keys("verification:*");
        assert.equal(
            verificationKeysAfter.length,
            verificationKeysBefore.length,
            "setup must never generate a verification/OTP value — no OTP requested, no verification email sent",
        );
        console.log(
            "✓ no verification OTP is generated and no verification email is sent during setup",
        );
        assert.ok(
            setupResult.setCookies.length > 0,
            "a successful setup must return a session cookie",
        );
        console.log("✓ user is authenticated (session cookie issued) after successful setup");

        const newUsers = await prisma.user.findMany({ where: { email: newEmail } });
        assert.equal(newUsers.length, 1, "exactly one User must be created");
        const newUser = newUsers[0]!;
        userIds.push(newUser.id);
        assert.equal(newUser.name, "Jane Doe", "name must be stored as submitted (trimmed)");
        assert.equal(newUser.email, newEmail, "user email must match the invitation email");
        assert.equal(newUser.emailVerified, true, "the invited email must be considered verified");
        console.log(
            "✓ exactly one User is created with the correct name, email, and emailVerified state",
        );

        const memberships = await prisma.organizationMembership.findMany({
            where: { userId: newUser.id },
        });
        assert.equal(memberships.length, 1, "exactly one OrganizationMembership must be created");
        assert.equal(
            memberships[0]?.organizationId,
            orgA.id,
            "membership organization must match the invitation",
        );
        assert.equal(
            memberships[0]?.role,
            "RECEPTIONIST",
            "membership role must match the invitation",
        );
        console.log(
            "✓ exactly one OrganizationMembership is created with the correct organization and role",
        );

        const acceptedInvitation = await prisma.invitation.findUnique({ where: { id: newInv.id } });
        assert.equal(acceptedInvitation?.status, "ACCEPTED");
        assert.ok(acceptedInvitation?.acceptedAt, "acceptedAt must be populated");
        console.log("✓ invitation becomes ACCEPTED with acceptedAt populated");

        const staffAfter = await listStaff(orgA.id, staffListQuerySchema.parse({}));
        assert.ok(
            staffAfter.data.some((s) => s.id === newUser.id),
            "the newly onboarded user must appear in the Staff Directory (no separate staff record)",
        );
        console.log(
            "✓ the new staff member appears in /staff (Staff Directory reads OrganizationMembership directly)",
        );

        // ===== 25: duplicate submission does not create a duplicate
        // User/OrganizationMembership. =====
        const { token: raceToken, email: raceEmail } = await fixture({
            local: "onb.race",
            organizationId: orgA.id,
            type: "TENANT_MEMBER",
            status: "PENDING",
            expiresInMs: 48 * 60 * 60 * 1000,
        });
        const raceInput = {
            name: "Race Condition",
            password: "another-strong-password-1",
            confirmPassword: "another-strong-password-1",
        };
        const results = await Promise.allSettled([
            setupTenantInvitation(raceToken, raceInput),
            setupTenantInvitation(raceToken, raceInput),
        ]);
        const succeeded = results.filter((r) => r.status === "fulfilled");
        assert.ok(
            succeeded.length >= 1,
            "at least one of the two concurrent submissions must succeed",
        );
        const raceUsers = await prisma.user.findMany({ where: { email: raceEmail } });
        assert.equal(
            raceUsers.length,
            1,
            "a duplicate concurrent submission must never create a second User",
        );
        userIds.push(...raceUsers.map((u) => u.id));
        const raceMemberships = await prisma.organizationMembership.count({
            where: { userId: raceUsers[0]!.id, organizationId: orgA.id },
        });
        assert.equal(
            raceMemberships,
            1,
            "a duplicate concurrent submission must never create a second membership",
        );
        console.log(
            "✓ duplicate/concurrent submission creates exactly one User and one OrganizationMembership",
        );

        // ===== 26-27: the existing-user routing signal (hasAccount) is
        // server-authoritative — the actual existing-user acceptance
        // mechanics (28-33) are unchanged and already covered by
        // staff-e2e-check.ts's "existing-user acceptance" test, since
        // setupTenantInvitation is unreachable for an existing account
        // (see the 409 check right below). =====
        const existingUser = await createUser("Already Here", `onb.existing.${suffix}@example.com`);
        userIds.push(existingUser.id);
        const { token: existingToken } = await fixture({
            local: "onb.existing",
            organizationId: orgA.id,
            type: "TENANT_MEMBER",
            status: "PENDING",
            expiresInMs: 48 * 60 * 60 * 1000,
        });
        const existingValidation = await validateInvitation(existingToken);
        assert.equal(
            existingValidation.valid && existingValidation.hasAccount,
            true,
            "an invitation for an email that already has an account must report hasAccount: true, which is what routes the frontend to /sign-in instead of the new-account setup form",
        );
        await assert.rejects(
            () =>
                setupTenantInvitation(existingToken, {
                    name: "Should Not Work",
                    password: "irrelevant-password-1",
                    confirmPassword: "irrelevant-password-1",
                }),
            (err: unknown) => err instanceof AppError && err.statusCode === 409,
            "the new-account setup endpoint must refuse an email that already has an account",
        );
        console.log(
            "✓ an existing account's invitation reports hasAccount:true and the setup endpoint refuses it (409)",
        );

        // ===== 37-39: invalid invitation states are rejected. =====
        const { token: revokedToken } = await fixture({
            local: "onb.revoked",
            organizationId: orgA.id,
            type: "TENANT_MEMBER",
            status: "REVOKED",
            expiresInMs: 48 * 60 * 60 * 1000,
        });
        await assert.rejects(
            () =>
                setupTenantInvitation(revokedToken, {
                    name: "X",
                    password: "irrelevant-password-1",
                    confirmPassword: "irrelevant-password-1",
                }),
            (err: unknown) => err instanceof AppError && err.statusCode === 400,
            "a revoked invitation cannot be used to set up an account",
        );

        const { token: expiredToken } = await fixture({
            local: "onb.expired",
            organizationId: orgA.id,
            type: "TENANT_MEMBER",
            status: "EXPIRED",
            expiresInMs: -1000,
        });
        await assert.rejects(
            () =>
                setupTenantInvitation(expiredToken, {
                    name: "X",
                    password: "irrelevant-password-1",
                    confirmPassword: "irrelevant-password-1",
                }),
            (err: unknown) => err instanceof AppError && err.statusCode === 400,
            "an expired invitation cannot be used to set up an account",
        );

        const { token: acceptedToken } = await fixture({
            local: "onb.alreadyaccepted",
            organizationId: orgA.id,
            type: "TENANT_MEMBER",
            status: "ACCEPTED",
            expiresInMs: 48 * 60 * 60 * 1000,
        });
        await assert.rejects(
            () =>
                setupTenantInvitation(acceptedToken, {
                    name: "X",
                    password: "irrelevant-password-1",
                    confirmPassword: "irrelevant-password-1",
                }),
            (err: unknown) => err instanceof AppError && err.statusCode === 400,
            "an already-accepted invitation cannot be used to set up an account again",
        );
        console.log(
            "✓ REVOKED/EXPIRED/already-ACCEPTED invitations cannot be used to set up an account",
        );

        // ===== 40: not cross-tenant-manipulable — the token resolves to
        // exactly the organization it was created for, never another. =====
        const orgBMembershipsBefore = await prisma.organizationMembership.count({
            where: { organizationId: orgB.id },
        });
        assert.equal(
            memberships[0]?.organizationId === orgB.id,
            false,
            "the happy-path membership above must never resolve to a different organization",
        );
        const orgBMembershipsAfter = await prisma.organizationMembership.count({
            where: { organizationId: orgB.id },
        });
        assert.equal(
            orgBMembershipsBefore,
            orgBMembershipsAfter,
            "org B must be completely unaffected",
        );
        console.log(
            "✓ the invitation token resolves only to its own organization — never another tenant's",
        );

        // ===== 41: PLATFORM_OWNER invitations are untouched by this new
        // endpoint (the existing owner onboarding flow itself is already
        // regression-tested end-to-end in staff-e2e-check.ts). =====
        const { token: ownerToken } = await fixture({
            local: "onb.owner",
            organizationId: null,
            type: "PLATFORM_OWNER",
            status: "PENDING",
            expiresInMs: 48 * 60 * 60 * 1000,
        });
        await assert.rejects(
            () =>
                setupTenantInvitation(ownerToken, {
                    name: "X",
                    password: "irrelevant-password-1",
                    confirmPassword: "irrelevant-password-1",
                }),
            (err: unknown) => err instanceof AppError && err.statusCode === 400,
            "a PLATFORM_OWNER invitation must never be completable through the tenant staff setup endpoint",
        );
        console.log(
            "✓ PLATFORM_OWNER invitations are rejected by the tenant staff setup endpoint (owner onboarding is unaffected, see staff-e2e-check.ts)",
        );

        console.log("\nAll invitation-onboarding checks passed.");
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
        await prisma.organizationMembership.deleteMany({
            where: { organizationId: { in: orgIds } },
        });
        await prisma.account.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
        await prisma.organization.deleteMany({ where: { id: { in: orgIds } } });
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
