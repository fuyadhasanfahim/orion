import { test } from "node:test";
import assert from "node:assert/strict";
import { subscriptionNotice } from "./subscription.ts";

const base = {
  plan: "STARTER" as const,
  status: "ACTIVE" as const,
  periodEnd: "2026-10-10T00:00:00.000Z",
  graceEndsAt: "2026-10-13T00:00:00.000Z",
  daysLeft: 3,
};

test("nothing to say while the subscription is healthy", () => {
  assert.equal(subscriptionNotice({ ...base, phase: "active", access: "full" }), null);
  assert.equal(subscriptionNotice({ ...base, phase: "trial", access: "full", status: "TRIALING" }), null);
});

test("warns before the end, then escalates", () => {
  const soon = subscriptionNotice({ ...base, phase: "ending_soon", access: "full" });
  assert.equal(soon?.tone, "warning");
  assert.match(soon!.title, /ends in 3 days/);
  assert.match(
    subscriptionNotice({ ...base, phase: "ending_soon", access: "full", status: "TRIALING", daysLeft: 1 })!.title,
    /free trial ends in 1 day /,
  );
  assert.equal(subscriptionNotice({ ...base, phase: "grace", access: "full" })?.tone, "destructive");
  assert.match(subscriptionNotice({ ...base, phase: "expired", access: "read_only" })!.title, /read-only/);
  assert.match(subscriptionNotice({ ...base, phase: "cancelled", access: "locked" })!.title, /cancelled/);
});
