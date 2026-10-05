// Runnable self-check for role/member permissions: defaults match the role
// gates the app shipped with, role overrides and member overrides apply in
// the right order, prerequisites are enforced, OWNER is untouchable, only
// diffs are stored, and the gates read the resolved permissions.
// Creates its own temporary users/organization and deletes them on exit.
// Run with:
//   pnpm check:permissions
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../core/errors.js";
import { PERMISSION_KEYS, resolvePermissions, type Permission } from "../lib/permissions.js";
import { getTenantContext, loadMemberPermissions } from "../modules/tenant/tenant.service.js";
import {
    getMemberPermissions,
    getPermissionsOverview,
    resetRolePermissions,
    updateMemberPermissions,
    updateRolePermissions,
} from "../modules/permissions/permissions.service.js";
import {
    requireOwner,
    requirePermission,
    type TenantScopedRequest,
} from "../middlewares/require-tenant-context.js";
import type { TenantRole } from "../generated/prisma/enums.js";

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
    const org = await prisma.organization.create({
        data: {
            name: `E2E Perm ${suffix}`,
            slug: `e2e-perm-${suffix}`,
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
        return { user, membership };
    }

    try {
        // --- 1. Defaults reproduce the original hardcoded role gates. ---
        const expected: Record<TenantRole, Permission[]> = {
            OWNER: [
                "reservations.manage",
                "rooms.manage",
                "rooms.status",
                "rates.manage",
                "tasks.manage",
                "billing.view",
                "billing.manage",
                "billing.void",
                "billing.discount",
                "billing.discount_override",
                "reports.view",
                "staff.invite",
                "staff.manage",
                "settings.manage",
            ],
            ADMIN: [
                "reservations.manage",
                "rooms.manage",
                "rooms.status",
                "rates.manage",
                "tasks.manage",
                "billing.view",
                "billing.manage",
                "billing.void",
                "billing.discount",
                "billing.discount_override",
                "reports.view",
                "staff.invite",
                "staff.manage",
                "settings.manage",
            ],
            MANAGER: [
                "reservations.manage",
                "rooms.manage",
                "rooms.status",
                "rates.manage",
                "tasks.manage",
                "billing.view",
                "billing.manage",
                "billing.void",
                "billing.discount",
                "reports.view",
            ],
            RECEPTIONIST: ["reservations.manage", "tasks.manage", "billing.view", "billing.manage"],
            HOUSEKEEPER: [],
            ACCOUNTANT: ["billing.view", "billing.manage", "billing.void", "reports.view"],
            MAINTENANCE: [],
        };
        for (const [role, perms] of Object.entries(expected)) {
            assert.deepEqual(resolvePermissions(role as TenantRole), perms, `${role} defaults`);
        }
        console.log("✓ role defaults match the original role gates");

        const owner = await member("OWNER", "Owner");
        const rec = await member("RECEPTIONIST", "Rec");
        const rec2 = await member("RECEPTIONIST", "RecTwo");
        const hk = await member("HOUSEKEEPER", "Hk");

        // --- 2. Role overrides: grant and revoke, only diffs stored. ---
        await updateRolePermissions(org.id, "HOUSEKEEPER", { "rooms.status": true });
        await updateRolePermissions(org.id, "RECEPTIONIST", {
            "reservations.manage": false,
            "billing.view": true, // already the default → must not be stored
        });
        assert.equal(
            await prisma.rolePermission.count({ where: { organizationId: org.id } }),
            2,
            "only the two real deviations are stored",
        );
        assert.ok(
            (await loadMemberPermissions(org.id, hk.membership.id, "HOUSEKEEPER")).includes(
                "rooms.status",
            ),
        );
        assert.ok(
            !(await loadMemberPermissions(org.id, rec.membership.id, "RECEPTIONIST")).includes(
                "reservations.manage",
            ),
        );
        const overview = await getPermissionsOverview(org.id);
        const hkRole = overview.roles.find((r) => r.role === "HOUSEKEEPER")!;
        assert.deepEqual(hkRole.permissions["rooms.status"], { granted: true, isDefault: false });
        assert.equal(overview.roles.find((r) => r.role === "OWNER")!.editable, false);
        console.log("✓ role overrides grant/revoke and store only deviations from defaults");

        // --- 3. Member overrides beat the role; prerequisites cascade. ---
        let rec2Perms = await updateMemberPermissions(org.id, rec2.user.id, {
            "reservations.manage": true, // back on for this one receptionist
            "billing.view": false, // and no billing at all → manage goes too
        });
        assert.ok(rec2Perms.effective.includes("reservations.manage"));
        assert.ok(!rec2Perms.effective.includes("billing.view"));
        assert.ok(
            !rec2Perms.effective.includes("billing.manage"),
            "billing.manage without its prerequisite billing.view is not effective",
        );
        assert.ok(!rec2Perms.fromRole.includes("reservations.manage"), "role alone still says no");
        rec2Perms = await updateMemberPermissions(org.id, rec2.user.id, { "billing.view": null });
        assert.ok(
            rec2Perms.effective.includes("billing.manage"),
            "clearing the override restores the role",
        );
        assert.deepEqual(rec2Perms.overrides, { "reservations.manage": true });
        console.log("✓ member overrides beat role overrides; prerequisites cascade; null clears");

        // --- 4. Tenant context carries the resolved permissions. ---
        const ctx = await getTenantContext({
            userId: rec2.user.id,
            userName: "RecTwo",
            userEmail: rec2.user.email,
            platformRole: "USER",
            viewOrganizationId: null,
        });
        assert.ok(ctx.access.permissions.includes("reservations.manage"));
        console.log("✓ tenant context exposes effective permissions");

        // --- 5. Gates read resolved permissions; owner-only management. ---
        const gate = requirePermission("rooms.status");
        assert.equal(
            runGate(gate, { mode: "TENANT", role: "HOUSEKEEPER", permissions: ["rooms.status"] }),
            null,
        );
        assert.ok(
            runGate(gate, { mode: "TENANT", role: "HOUSEKEEPER", permissions: [] }) instanceof
                AppError,
        );
        assert.ok(
            runGate(gate, { mode: "TENANT", role: "MANAGER" }) === null,
            "no resolved list → role defaults",
        );
        const pv = runGate(gate, { mode: "PLATFORM_VIEW", role: "SUPER_ADMIN" }) as AppError;
        assert.equal(pv.message, "Platform view is read-only");
        assert.equal(runGate(requireOwner, { mode: "TENANT", role: "OWNER" }), null);
        assert.ok(runGate(requireOwner, { mode: "TENANT", role: "ADMIN" }) instanceof AppError);
        console.log("✓ requirePermission uses resolved permissions; requireOwner gates management");

        // --- 6. OWNER is untouchable; reset clears a role. ---
        await assert.rejects(
            () => updateMemberPermissions(org.id, owner.user.id, { "billing.view": false }),
            (err: unknown) => err instanceof AppError && err.statusCode === 409,
        );
        await assert.rejects(
            () =>
                prisma.rolePermission.create({
                    data: {
                        organizationId: org.id,
                        role: "OWNER",
                        permission: "billing.view",
                        granted: false,
                    },
                }),
            (err: unknown) => JSON.stringify(err).includes("role_permission_not_owner"),
        );
        assert.equal(
            (await getMemberPermissions(org.id, owner.user.id)).effective.length,
            PERMISSION_KEYS.length,
        );
        await resetRolePermissions(org.id, "RECEPTIONIST");
        assert.ok(
            (await loadMemberPermissions(org.id, rec.membership.id, "RECEPTIONIST")).includes(
                "reservations.manage",
            ),
        );
        console.log("✓ owner can't be restricted (app + DB); reset restores role defaults");

        console.log("\nAll permission checks passed.");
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
    .finally(() => prisma.$disconnect());
