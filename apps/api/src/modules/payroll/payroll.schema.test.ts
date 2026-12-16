import assert from "node:assert/strict";
import { test } from "node:test";
import { payrollAmountsSchema, payrollMonthSchema, payrollTransitionSchema } from "./payroll.schema.js";

test("payroll accepts paisa and computes exact monthly net pay", () => {
    const pay = payrollAmountsSchema.parse({ baseSalary: "25000.10", allowances: "2500.25", deductions: "500.05" });
    assert.equal(pay.baseSalary.plus(pay.allowances).minus(pay.deductions).toFixed(2), "27000.30");
});

test("payroll allows zero net pay and rejects negative or over-precision amounts", () => {
    const pay = { baseSalary: "100.10", allowances: "5.20", deductions: "105.30" };
    assert.equal(payrollAmountsSchema.safeParse(pay).success, true);
    for (const deductions of ["105.31", "-1", "0.001", "oops"]) {
        assert.equal(payrollAmountsSchema.safeParse({ ...pay, deductions }).success, false);
    }
});

test("payroll periods use a calendar month", () => {
    assert.equal(payrollMonthSchema.safeParse("2026-12").success, true);
    for (const month of ["2026-00", "2026-13", "2026-1", "2026-12-01"]) {
        assert.equal(payrollMonthSchema.safeParse(month).success, false);
    }
});

test("payment recording requires a reference and every transition requires a revision", () => {
    assert.equal(payrollTransitionSchema.safeParse({ action: "approve" }).success, false);
    assert.equal(payrollTransitionSchema.safeParse({ action: "pay", revision: 3 }).success, false);
    assert.equal(payrollTransitionSchema.safeParse({ action: "pay", revision: 3, paymentReference: "  " }).success, false);
    assert.deepEqual(payrollTransitionSchema.parse({ action: "pay", revision: 3, paymentReference: "  BANK-123  " }), {
        action: "pay",
        revision: 3,
        paymentReference: "BANK-123",
    });
});
