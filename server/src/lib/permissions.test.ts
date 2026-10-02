import { test } from "node:test";
import assert from "node:assert/strict";
import { PERMISSION_KEYS, resolvePermissions } from "./permissions.js";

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

test("a permission whose prerequisite is missing is dropped", () => {
    // Accountants can bill by default; without billing.view that's unusable.
    const perms = resolvePermissions("ACCOUNTANT", new Map([["billing.view", false]]));
    assert.ok(!perms.includes("billing.manage"));
    assert.ok(!perms.includes("billing.void"));
});
