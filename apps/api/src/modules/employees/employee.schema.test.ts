import assert from "node:assert/strict";
import { test } from "node:test";
import { createEmployeeSchema, employeeInputSchema, employeeInviteSchema } from "./employee.schema.js";

const employee = {
    name: "Samira Rahman",
    mobile: "01712 345678",
    department: "Front desk",
    designation: "Supervisor",
    salary: { baseSalary: "24000.50", effectiveDate: "2026-12-16" },
};

test("employees can be added without sign-in access and keep the exact salary effective day", () => {
    const profile = createEmployeeSchema.parse(employee);
    assert.equal(profile.email, null);
    assert.equal(profile.employmentStatus, "ACTIVE");
    assert.equal(profile.mobile, "+8801712345678");
    assert.equal(profile.salary.effectiveDate.toISOString(), "2026-12-16T00:00:00.000Z");
    assert.equal(profile.salary.baseSalary, "24000.50");
});

test("new employees need a mobile number, department, designation and positive salary", () => {
    for (const field of ["mobile", "department", "designation", "salary"] as const) {
        assert.equal(createEmployeeSchema.safeParse({ ...employee, [field]: undefined }).success, false);
    }
    for (const salary of [
        { ...employee.salary, baseSalary: "0.00" },
        { ...employee.salary, effectiveDate: "2026-12" },
        { ...employee.salary, effectiveDate: "2026-02-30" },
    ]) {
        assert.equal(createEmployeeSchema.safeParse({ ...employee, salary }).success, false);
    }
    assert.equal(employeeInputSchema.safeParse({ name: employee.name, employmentStatus: "ACTIVE" }).success, true);
});

test("an invitation requires a valid email and an invitable role", () => {
    const invite = { email: " Samira@Example.com ", role: "MANAGER" };
    assert.equal(employeeInviteSchema.parse(invite).email, "samira@example.com");
    assert.equal(employeeInviteSchema.safeParse({ ...invite, email: "" }).success, false);
    assert.equal(employeeInviteSchema.safeParse({ ...invite, role: "OWNER" }).success, false);
});
