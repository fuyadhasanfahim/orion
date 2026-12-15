import { test } from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "../../generated/prisma/client.js";
import { computeTotals } from "./billing.service.js";

const D = (v: string) => new Prisma.Decimal(v);
const fixed = (t: ReturnType<typeof computeTotals>) =>
    [t.serviceCharge, t.vatAmount, t.total].map((d) => d.toFixed(2));

test("service charge on the subtotal, VAT on subtotal + service charge", () => {
    assert.deepEqual(fixed(computeTotals(D("15000"), D("10"), D("15"))), [
        "1500.00",
        "2475.00",
        "18975.00",
    ]);
});

test("each line rounds half-up to the paisa, and the lines add up to the total", () => {
    const t = computeTotals(D("15099.99"), D("10"), D("15"));
    assert.deepEqual(fixed(t), ["1510.00", "2491.50", "19101.49"]);
    assert.ok(D("15099.99").plus(t.serviceCharge).plus(t.vatAmount).equals(t.total));
});

test("no taxes, no extras", () => {
    assert.deepEqual(fixed(computeTotals(D("999.99"), D("0"), D("0"))), ["0.00", "0.00", "999.99"]);
});
