import { test } from "node:test";
import assert from "node:assert/strict";
import { PERMISSION_KEYS, resolvePermissions } from "./permissions.js";
import {
    updateMemberPermissionsSchema,
    updateRolePermissionsSchema,
} from "../modules/permissions/permissions.schema.js";

test("the owner always has everything", () => {
    assert.deepEqual(
        resolvePermissions("OWNER", new Map([["billing.view", false]])),
        PERMISSION_KEYS,
    );
});

test("member override beats role override beats role default", () => {
    const role = new Map([["reports.view", true]]);
    assert.ok(resolvePermissions("RECEPTIONIST", role).includes("reports.view"));
    assert.ok(
        !resolvePermissions("RECEPTIONIST", role, new Map([["reports.view", false]])).includes(
            "reports.view",
        ),
    );
});

test("a grant automatically includes transitive prerequisites", () => {
    const perms = resolvePermissions("HOUSEKEEPER", new Map([["billing.discount_override", true]]));
    assert.deepEqual(perms, [
        "rooms.view",
        "billing.view",
        "billing.discount",
        "billing.discount_override",
    ]);
});

test("an explicit prerequisite denial blocks transitive dependents", () => {
    // Accountants can bill by default; without billing.view that's unusable.
    const perms = resolvePermissions("ACCOUNTANT", new Map([["billing.view", false]]));
    assert.ok(!perms.includes("billing.manage"));
    assert.ok(!perms.includes("billing.void"));
    const discounts = resolvePermissions("ADMIN", new Map([["billing.view", false]]));
    assert.ok(!discounts.includes("billing.discount_override"));
});

test("a staff grant includes room access even if the role denies it", () => {
    const role = new Map([["rooms.view", false]]);
    const overrides = new Map([["reservations.manage", true]]);
    assert.deepEqual(resolvePermissions("MAINTENANCE", role, overrides), [
        "reservations.manage",
        "rooms.view",
    ]);
    overrides.set("rooms.view", false);
    assert.deepEqual(resolvePermissions("MAINTENANCE", role, overrides), []);
});

test("permission updates accept individual changes and validate keys", () => {
    assert.ok(
        updateRolePermissionsSchema.safeParse({
            permissions: { "reservations.manage": true, "rooms.view": null },
        }).success,
    );
    assert.ok(
        updateMemberPermissionsSchema.safeParse({
            overrides: { "rooms.view": null },
        }).success,
    );
    assert.ok(
        !updateRolePermissionsSchema.safeParse({
            permissions: { "rooms.invalid": true },
        }).success,
    );
});
