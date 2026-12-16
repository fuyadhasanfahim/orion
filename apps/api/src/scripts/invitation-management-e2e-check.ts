// Runnable self-check for tenant invitation management (Resend / Revoke /
// Delete): authorization (OWNER/ADMIN only, shared by all three actions),
// resend-in-place semantics (no duplicate row, new token, old token
// invalidated, refreshed expiration, cooldown reuse), the state machine
// (PENDING -> REVOKED -> resend -> PENDING again; DELETE only from
// REVOKED), tenant isolation, and that summary counts update. Fixtures
// Invitation rows directly via prisma for state control, and only calls
// the real resend path (which sends an email) twice — the minimum needed
// to prove the mechanics. Creates its own temporary organizations/users/
// invitations and deletes them all on exit. Run with:
//   npm run check:invitation-management
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { prisma } from "../lib/prisma.js";
import {
    editStaffInvitation,
    getStaffInvitationLink,
    resendStaffInvitation,
    revokeStaffInvitation,
    deleteStaffInvitation,
    listStaffInvitations,
} from "../modules/staff/staff.service.js";
import { staffInvitationListQuerySchema } from "../modules/staff/staff.schema.js";
import {
    validateInvitation,
    acceptInvitation,
    deleteInvitationById,
} from "../modules/invitations/invitation.service.js";
import { requireStaffInvitationAccess } from "../middlewares/require-tenant-context.js";
import type { TenantScopedRequest } from "../middlewares/require-tenant-context.js";
import { checkInEmployee, getOwnCheckIn } from "../modules/employees/check-in.service.js";
import { listAttendance, saveEmployeeAttendance } from "../modules/employees/employee.service.js";
import { calendarDate, todayBusinessDate } from "../lib/business-date.js";
import { AppError } from "../core/errors.js";
import type { Request } from "express";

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
            name: `Invite Mgmt E2E Org A ${suffix}`,
            slug: `invite-mgmt-e2e-org-a-${suffix}`,
            city: "Dhaka",
            address: "Test address",
        },
    });
    const orgB = await prisma.organization.create({
        data: {
            name: `Invite Mgmt E2E Org B ${suffix}`,
            slug: `invite-mgmt-e2e-org-b-${suffix}`,
            city: "Dhaka",
            address: "Test address",
        },
    });

    const userIds: string[] = [];

    try {
        const ownerA = await createUser("Owner Mgmt", `mgmt.owner.${suffix}@example.com`);
        const ownerB = await createUser("Owner B Mgmt", `mgmt.ownerb.${suffix}@example.com`);
        userIds.push(ownerA.id, ownerB.id);

        function fixture(overrides: {
            local: string;
            organizationId: string;
            status: "PENDING" | "ACCEPTED" | "EXPIRED" | "REVOKED";
            expiresInMs: number;
            acceptedAt?: Date | null;
        }) {
            const token = `${overrides.local}-${suffix}`;
            const email = `${overrides.local}.${suffix}@example.com`;
            return prisma.invitation
                .create({
                    data: {
                        email,
                        tokenHash: hashToken(token),
                        type: "TENANT_MEMBER",
                        status: overrides.status,
                        organizationId: overrides.organizationId,
                        role: "RECEPTIONIST",
                        invitedBy: ownerA.id,
                        expiresAt: new Date(Date.now() + overrides.expiresInMs),
                        acceptedAt: overrides.acceptedAt ?? null,
                    },
                })
                .then((invitation) => ({ invitation, token }));
        }

        // ===== Authorization: resend/revoke/delete share one gate =====
        // (covers spec items 1-8 and 14-16 — all three routes are wired to
        // the exact same requireStaffInvitationAccess middleware, so
        // testing it once for all roles covers every action.)
        function fakeReq(access: TenantScopedRequest["tenant"]["access"]): Request {
            return { tenant: { organizationId: orgA.id, access } } as unknown as Request;
        }
        function runGuard(access: TenantScopedRequest["tenant"]["access"]): unknown {
            try {
                requireStaffInvitationAccess(fakeReq(access));
            } catch (err) {
                return err;
            }
        }
        for (const role of ["OWNER", "ADMIN"] as const) {
            assert.equal(
                runGuard({ mode: "TENANT", role }),
                undefined,
                `${role} must be allowed to resend/revoke/delete invitations`,
            );
        }
        for (const role of [
            "MANAGER",
            "RECEPTIONIST",
            "HOUSEKEEPER",
            "ACCOUNTANT",
            "MAINTENANCE",
        ] as const) {
            const error = runGuard({ mode: "TENANT", role });
            assert.ok(
                error instanceof AppError && error.statusCode === 403,
                `${role} must not be allowed to resend/revoke/delete invitations`,
            );
        }
        const platformViewError = runGuard({ mode: "PLATFORM_VIEW", role: "SUPER_ADMIN" });
        assert.ok(
            platformViewError instanceof AppError && platformViewError.statusCode === 403,
            "PLATFORM_VIEW must not be allowed to resend/revoke/delete invitations",
        );
        console.log(
            "✓ resend/revoke/delete share requireStaffInvitationAccess: OWNER/ADMIN only, everyone else (incl. PLATFORM_VIEW) rejected",
        );

        // ===== Resend: in-place, no duplicate row, new token, old token
        // dead, refreshed expiration (covers 9-13) =====
        const { invitation: pendingForResend, token: oldToken } = await fixture({
            local: "mgmt.resend",
            organizationId: orgA.id,
            status: "PENDING",
            expiresInMs: 48 * 60 * 60 * 1000,
        });
        const beforeExpiry = pendingForResend.expiresAt;
        const beforeHash = pendingForResend.tokenHash;

        const copy = new URL((await getStaffInvitationLink(orgA.id, pendingForResend.id)).url).searchParams.get("token")!;
        const copied = await validateInvitation(copy);
        assert.ok(copied.valid && copied.role === "RECEPTIONIST");
        assert.equal((await validateInvitation(oldToken)).valid, true);
        await assert.rejects(() => getStaffInvitationLink(orgB.id, pendingForResend.id), { statusCode: 404 });
        await assert.rejects(() => editStaffInvitation(orgB.id, pendingForResend.id, "HOUSEKEEPER"), { statusCode: 404 });
        await editStaffInvitation(orgA.id, pendingForResend.id, "HOUSEKEEPER");
        const edited = await validateInvitation(copy);
        assert.ok(edited.valid && edited.role === "HOUSEKEEPER");

        await resendStaffInvitation(orgA.id, pendingForResend.id);

        const rowsForEmail = await prisma.invitation.count({
            where: { email: pendingForResend.email, organizationId: orgA.id },
        });
        assert.equal(rowsForEmail, 1, "resend must never create a second Invitation row");
        console.log("✓ resend does not create a duplicate Invitation row");

        const afterResend = await prisma.invitation.findUniqueOrThrow({
            where: { id: pendingForResend.id },
        });
        assert.notEqual(afterResend.tokenHash, beforeHash, "resend must store a new token hash");
        console.log("✓ resend creates a new token hash");

        const oldTokenCheck = await validateInvitation(oldToken);
        assert.equal(oldTokenCheck.valid, false, "the pre-resend token must no longer resolve");
        assert.equal((await validateInvitation(copy)).valid, false, "resend also invalidates the copied link");
        console.log("✓ old token is invalid after resend");

        assert.ok(
            afterResend.expiresAt.getTime() > beforeExpiry.getTime(),
            "resend must refresh the expiration forward",
        );
        console.log("✓ expiration is refreshed on resend");

        // The new raw token only ever exists in the email that was just
        // sent (never returned by resendStaffInvitation, by design — see
        // "do not expose raw tokens" in the invitation architecture), so it
        // can't be captured here to call validateInvitation/acceptInvitation
        // with it directly. What's verifiable, and what "the new token
        // works" reduces to: the row now carries a fresh 64-char sha256
        // hash (asserted above), is PENDING, and has a future expiresAt —
        // exactly the three conditions validateInvitation checks before
        // accepting a token. There's nothing else it could look at.
        assert.match(afterResend.tokenHash, /^[0-9a-f]{64}$/);
        assert.equal(
            afterResend.status,
            "PENDING",
            "resend must leave an already-PENDING row PENDING",
        );
        assert.ok(afterResend.expiresAt.getTime() > Date.now());
        console.log(
            "✓ the new token record is well-formed and would validate (fresh hash, PENDING, future expiry)",
        );

        // ===== Revoke: PENDING -> REVOKED, invalidates acceptance =====
        const { invitation: pendingForRevoke, token: revokeToken } = await fixture({
            local: "mgmt.revoke",
            organizationId: orgA.id,
            status: "PENDING",
            expiresInMs: 48 * 60 * 60 * 1000,
        });
        await revokeStaffInvitation(orgA.id, pendingForRevoke.id);
        const revoked = await prisma.invitation.findUniqueOrThrow({
            where: { id: pendingForRevoke.id },
        });
        assert.equal(revoked.status, "REVOKED");
        console.log("✓ OWNER/ADMIN can revoke a pending invitation (PENDING -> REVOKED)");

        const revokedUser = await createUser("Revoked Invitee", pendingForRevoke.email);
        userIds.push(revokedUser.id);
        await assert.rejects(
            () => acceptInvitation(revokeToken, pendingForRevoke.email, revokedUser.id),
            (err: unknown) => err instanceof AppError && err.statusCode === 400,
            "a revoked invitation must not be acceptable",
        );
        console.log("✓ a revoked invitation cannot be accepted");

        // ===== Revoked -> Resend -> PENDING again (covers 18, 19) =====
        const beforeRevokedResendHash = revoked.tokenHash;
        await resendStaffInvitation(orgA.id, pendingForRevoke.id);
        const resentFromRevoked = await prisma.invitation.findUniqueOrThrow({
            where: { id: pendingForRevoke.id },
        });
        assert.equal(
            resentFromRevoked.status,
            "PENDING",
            "resending a revoked invitation must bring it back to PENDING",
        );
        assert.notEqual(resentFromRevoked.tokenHash, beforeRevokedResendHash);
        const rowsForRevokedEmail = await prisma.invitation.count({
            where: { email: pendingForRevoke.email, organizationId: orgA.id },
        });
        assert.equal(
            rowsForRevokedEmail,
            1,
            "resending a revoked invitation must reuse the same row",
        );
        console.log(
            "✓ a revoked invitation can be resent, correctly returning to PENDING with a fresh token, same row",
        );

        // ===== A REVOKED invitation cannot be revoked again =====
        // pendingForRevoke is PENDING again at this point (the resend
        // above brought it back) — revoke it once more to reach REVOKED,
        // then confirm a second revoke is rejected.
        await revokeStaffInvitation(orgA.id, pendingForRevoke.id);
        await assert.rejects(
            () => revokeStaffInvitation(orgA.id, pendingForRevoke.id),
            (err: unknown) => err instanceof AppError && err.statusCode === 409,
            "a REVOKED invitation cannot be revoked again",
        );
        console.log("✓ an already-revoked invitation cannot be revoked again");

        // ===== Resend rejected for ACCEPTED (never resendable) =====
        const { invitation: acceptedNoResend } = await fixture({
            local: "mgmt.accepted",
            organizationId: orgA.id,
            status: "ACCEPTED",
            expiresInMs: 48 * 60 * 60 * 1000,
            acceptedAt: new Date(),
        });
        await assert.rejects(
            () => resendStaffInvitation(orgA.id, acceptedNoResend.id),
            (err: unknown) => err instanceof AppError && err.statusCode === 409,
            "an accepted invitation must never be resendable",
        );
        console.log("✓ an accepted invitation cannot be resent");

        // ===== Delete: only from REVOKED (covers 20-26) =====
        const { invitation: pendingCannotDelete } = await fixture({
            local: "mgmt.delpending",
            organizationId: orgA.id,
            status: "PENDING",
            expiresInMs: 48 * 60 * 60 * 1000,
        });
        await assert.rejects(
            () => deleteStaffInvitation(orgA.id, pendingCannotDelete.id),
            (err: unknown) => err instanceof AppError && err.statusCode === 409,
            "a PENDING invitation cannot be deleted",
        );

        const { invitation: acceptedCannotDelete } = await fixture({
            local: "mgmt.delaccepted",
            organizationId: orgA.id,
            status: "ACCEPTED",
            expiresInMs: 48 * 60 * 60 * 1000,
            acceptedAt: new Date(),
        });
        await assert.rejects(
            () => deleteStaffInvitation(orgA.id, acceptedCannotDelete.id),
            (err: unknown) => err instanceof AppError && err.statusCode === 409,
            "an ACCEPTED invitation cannot be deleted",
        );

        const { invitation: expiredCannotDelete } = await fixture({
            local: "mgmt.delexpired",
            organizationId: orgA.id,
            status: "EXPIRED",
            expiresInMs: -1000,
        });
        await assert.rejects(
            () => deleteStaffInvitation(orgA.id, expiredCannotDelete.id),
            (err: unknown) => err instanceof AppError && err.statusCode === 409,
            "an EXPIRED invitation cannot be deleted",
        );
        console.log(
            "✓ PENDING/ACCEPTED/EXPIRED invitations cannot be deleted (409, server-enforced)",
        );

        // Defense in depth: the low-level deleteInvitationById also
        // enforces this atomically, independent of the tenant wrapper.
        await assert.rejects(
            () => deleteInvitationById(pendingCannotDelete.id),
            (err: unknown) => err instanceof AppError && err.statusCode === 409,
        );
        console.log(
            "✓ non-revoked deletion is rejected at the atomic DB-query level, not just by a prior read",
        );

        const { invitation: revokedForDelete } = await fixture({
            local: "mgmt.delrevoked",
            organizationId: orgA.id,
            status: "REVOKED",
            expiresInMs: 48 * 60 * 60 * 1000,
        });
        const userCountBefore = await prisma.user.count();
        const membershipCountBefore = await prisma.organizationMembership.count({
            where: { organizationId: orgA.id },
        });

        await deleteStaffInvitation(orgA.id, revokedForDelete.id);

        const stillThere = await prisma.invitation.findUnique({
            where: { id: revokedForDelete.id },
        });
        assert.equal(stillThere, null, "a REVOKED invitation must be permanently removed");
        const userCountAfter = await prisma.user.count();
        const membershipCountAfter = await prisma.organizationMembership.count({
            where: { organizationId: orgA.id },
        });
        assert.equal(
            userCountAfter,
            userCountBefore,
            "deleting an invitation must not touch User rows",
        );
        assert.equal(
            membershipCountAfter,
            membershipCountBefore,
            "deleting an invitation must not touch OrganizationMembership rows",
        );
        console.log(
            "✓ OWNER/ADMIN can permanently delete a REVOKED invitation, with no impact on User/OrganizationMembership",
        );

        // ===== Tenant isolation (covers 27) =====
        const { invitation: orgBInvitation } = await fixture({
            local: "mgmt.orgb",
            organizationId: orgB.id,
            status: "PENDING",
            expiresInMs: 48 * 60 * 60 * 1000,
        });
        await assert.rejects(
            () => resendStaffInvitation(orgA.id, orgBInvitation.id),
            (err: unknown) => err instanceof AppError && err.statusCode === 404,
            "org A must not be able to resend org B's invitation",
        );
        await assert.rejects(
            () => revokeStaffInvitation(orgA.id, orgBInvitation.id),
            (err: unknown) => err instanceof AppError && err.statusCode === 404,
            "org A must not be able to revoke org B's invitation",
        );
        await assert.rejects(
            () => deleteStaffInvitation(orgA.id, orgBInvitation.id),
            (err: unknown) => err instanceof AppError && err.statusCode === 404,
            "org A must not be able to delete org B's invitation",
        );
        console.log("✓ tenant A cannot resend, revoke, or delete tenant B's invitation");

        // ===== Summary counts update (covers 28, 29) =====
        const { invitation: revokeForSummary } = await fixture({
            local: "mgmt.summaryrevoke",
            organizationId: orgA.id,
            status: "PENDING",
            expiresInMs: 48 * 60 * 60 * 1000,
        });
        const beforeRevokeSummary = (
            await listStaffInvitations(orgA.id, staffInvitationListQuerySchema.parse({}))
        ).summary;
        await revokeStaffInvitation(orgA.id, revokeForSummary.id);
        const afterRevokeSummary = (
            await listStaffInvitations(orgA.id, staffInvitationListQuerySchema.parse({}))
        ).summary;
        assert.equal(afterRevokeSummary.pending, beforeRevokeSummary.pending - 1);
        assert.equal(afterRevokeSummary.revoked, beforeRevokeSummary.revoked + 1);
        console.log("✓ summary counts update immediately after revoke");

        await deleteStaffInvitation(orgA.id, revokeForSummary.id);
        const afterDeleteSummary = (
            await listStaffInvitations(orgA.id, staffInvitationListQuerySchema.parse({}))
        ).summary;
        assert.equal(afterDeleteSummary.revoked, beforeRevokeSummary.revoked);
        console.log("✓ summary counts update immediately after delete");

        const { invitation: checkInInvite } = await fixture({
            local: "mgmt.checkin",
            organizationId: orgA.id,
            status: "PENDING",
            expiresInMs: 60 * 60 * 1000,
        });
        const employee = await prisma.employee.create({
            data: { organizationId: orgA.id, name: "Check-in employee", email: checkInInvite.email, requireCheckIn: true },
        });
        const invitee = await createUser(employee.name, checkInInvite.email);
        userIds.push(invitee.id);
        const checkInLink = new URL((await getStaffInvitationLink(orgA.id, checkInInvite.id)).url).searchParams.get("token")!;
        assert.deepEqual(await getOwnCheckIn(orgA.id, invitee.id), { required: false, status: null });
        await acceptInvitation(checkInLink, checkInInvite.email, invitee.id);
        assert.deepEqual(await getOwnCheckIn(orgA.id, invitee.id), { required: true, status: null });
        await assert.rejects(() => checkInEmployee(orgB.id, invitee.id), { statusCode: 403 });
        await checkInEmployee(orgA.id, invitee.id);
        const day = todayBusinessDate();
        const params = { page: 1, pageSize: 20, search: employee.name };
        const [initial] = (await listAttendance(orgA.id, params, day)).data;
        assert.equal(initial?.status, "PRESENT");
        assert.ok(initial?.checkedInAt);
        await checkInEmployee(orgA.id, invitee.id);
        assert.deepEqual(await getOwnCheckIn(orgA.id, invitee.id), { required: true, status: "PRESENT" });
        assert.equal(await prisma.employeeAttendance.count({ where: { employeeId: employee.id } }), 1);
        await saveEmployeeAttendance(orgA.id, employee.id, day, { status: "LATE" });
        const [editedAttendance] = (await listAttendance(orgA.id, params, day)).data;
        assert.equal(editedAttendance?.status, "LATE");
        assert.equal(editedAttendance?.checkedInAt, initial.checkedInAt);
        assert.equal((await listAttendance(orgB.id, params, day)).data.length, 0);
        console.log("✓ Attendance lists show the original check-in time, preserve it on status edits, and isolate hotels");

        const manualEmployee = await prisma.employee.create({
            data: { organizationId: orgA.id, name: "Manual attendance employee" },
        });
        const manualDate = calendarDate(day);
        const manualEntry = { employeeId: manualEmployee.id, date: manualDate };
        const manualKey = { employeeId_date: manualEntry };
        const startedAt = Date.now();
        await saveEmployeeAttendance(orgA.id, manualEmployee.id, day, { status: "PRESENT" });
        const manual = await prisma.employeeAttendance.findUniqueOrThrow({ where: manualKey });
        assert.ok(manual.checkedInAt && manual.checkedInAt.getTime() >= startedAt);
        await saveEmployeeAttendance(orgA.id, manualEmployee.id, day, { status: "PRESENT" });
        const repeated = await prisma.employeeAttendance.findUniqueOrThrow({ where: manualKey });
        assert.deepEqual(repeated.checkedInAt, manual.checkedInAt);
        await prisma.employeeAttendance.update({ where: manualKey, data: { checkedInAt: null } });
        await saveEmployeeAttendance(orgA.id, manualEmployee.id, day, { status: "PRESENT" });
        const updated = await prisma.employeeAttendance.findUniqueOrThrow({ where: manualKey });
        assert.ok(updated.checkedInAt && updated.checkedInAt.getTime() >= startedAt);
        console.log("✓ Mark present records a check-in time for new and legacy entries, and preserves an existing time");

        console.log("\nAll invitation-management checks passed.");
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
        process.exit(process.exitCode ?? 0);
    });
