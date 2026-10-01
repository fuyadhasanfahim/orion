// Runnable self-check for changing staff roles and removing staff: the
// owner is permanent, nobody edits themselves, only the owner touches the
// ADMIN tier, removal drops per-member overrides, and staff.manage gates it.
// Creates its own temporary users/organization and deletes them on exit.
// Run with:
//   pnpm check:staff-management
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../lib/prisma.js";
import { redis } from "../lib/redis.js";
import { AppError } from "../core/errors.js";
import { removeStaff, updateStaffRole } from "../modules/staff/staff.service.js";
import { updateStaffRoleSchema } from "../modules/staff/staff.schema.js";
import { resolvePermissions } from "../lib/permissions.js";
import type { TenantRole } from "../generated/prisma/enums.js";

const is = (status: number) => (err: unknown) =>
    err instanceof AppError && err.statusCode === status;

async function main() {
    const suffix = Date.now().toString(36);
    const org = await prisma.organization.create({
        data: {
            name: `E2E Staff Mgmt ${suffix}`,
            slug: `e2e-staff-mgmt-${suffix}`,
            city: "Dhaka",
            address: "x",
        },
    });
    const users: string[] = [];
    async function member(role: TenantRole, name: string) {
        const user = await prisma.user.create({
            data: { id: randomUUID(), name, email: `${name.toLowerCase()}-${suffix}@example.test` },
        });
        users.push(user.id);
        const membership = await prisma.organizationMembership.create({
            data: { organizationId: org.id, userId: user.id, role },
        });
        return { id: user.id, membershipId: membership.id, role };
    }

    try {
        const owner = await member("OWNER", "Owner");
        const admin = await member("ADMIN", "Admin");
        const admin2 = await member("ADMIN", "AdminTwo");
        const rec = await member("RECEPTIONIST", "Rec");
        const hk = await member("HOUSEKEEPER", "Hk");
        const asOwner = { userId: owner.id, role: "OWNER" };
        const asAdmin = { userId: admin.id, role: "ADMIN" };

        // Defaults: admins and owners manage staff, nobody else.
        assert.ok(resolvePermissions("ADMIN").includes("staff.manage"));
        assert.ok(!resolvePermissions("MANAGER").includes("staff.manage"));

        // Role change works and reports the previous role.
        const changed = await updateStaffRole(org.id, asAdmin, rec.id, "MANAGER");
        assert.equal(changed.member.role, "MANAGER");
        assert.equal(changed.previousRole, "RECEPTIONIST");
        console.log("✓ admin can move a receptionist to manager");

        // Guards.
        await assert.rejects(
            () => updateStaffRole(org.id, asAdmin, owner.id, "MANAGER"),
            is(409),
            "owner is permanent",
        );
        await assert.rejects(
            () => removeStaff(org.id, asAdmin, owner.id),
            is(409),
            "owner can't be removed",
        );
        await assert.rejects(
            () => updateStaffRole(org.id, asAdmin, admin.id, "MANAGER"),
            is(409),
            "not yourself",
        );
        await assert.rejects(
            () => updateStaffRole(org.id, asAdmin, hk.id, "ADMIN"),
            is(403),
            "admin can't mint admins",
        );
        await assert.rejects(
            () => updateStaffRole(org.id, asAdmin, admin2.id, "MANAGER"),
            is(403),
            "admin can't demote admin",
        );
        await assert.rejects(
            () => removeStaff(org.id, asAdmin, admin2.id),
            is(403),
            "admin can't remove admin",
        );
        assert.equal(
            updateStaffRoleSchema.safeParse({ role: "OWNER" }).success,
            false,
            "OWNER is never assignable",
        );
        await assert.rejects(() => updateStaffRole(org.id, asOwner, "nobody", "MANAGER"), is(404));
        console.log("✓ owner permanent, no self-edits, ADMIN tier owner-only, OWNER unassignable");

        // Owner can promote/demote admins.
        assert.equal((await updateStaffRole(org.id, asOwner, hk.id, "ADMIN")).member.role, "ADMIN");
        assert.equal(
            (await updateStaffRole(org.id, asOwner, hk.id, "HOUSEKEEPER")).member.role,
            "HOUSEKEEPER",
        );
        console.log("✓ owner can grant and remove the admin role");

        // Removal deletes the membership and its permission overrides, keeps the user.
        await prisma.memberPermission.create({
            data: {
                organizationId: org.id,
                membershipId: hk.membershipId,
                permission: "rooms.status",
                granted: true,
            },
        });
        const removed = await removeStaff(org.id, asAdmin, hk.id);
        assert.equal(removed.name, "Hk");
        assert.equal(
            await prisma.organizationMembership.count({ where: { id: hk.membershipId } }),
            0,
        );
        assert.equal(
            await prisma.memberPermission.count({ where: { membershipId: hk.membershipId } }),
            0,
        );
        assert.equal(
            await prisma.user.count({ where: { id: hk.id } }),
            1,
            "the account itself stays",
        );
        console.log("✓ removal drops membership and overrides, keeps the user account");

        console.log("\nAll staff management checks passed.");
    } finally {
        await prisma.organization.delete({ where: { id: org.id } });
        await prisma.user.deleteMany({ where: { id: { in: users } } });
    }
}

main()
    .catch((err) => {
        console.error(err);
        process.exitCode = 1;
    })
    // staff.service pulls in the invitation module, which opens Redis — close
    // it too or the process never exits.
    .finally(async () => {
        await prisma.$disconnect();
        await redis.quit();
    });
