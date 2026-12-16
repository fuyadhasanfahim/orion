import { Prisma, type EmployeePayrollMonth } from "../../generated/prisma/client.js";
import { AppError } from "../../core/errors.js";
import { calendarDate, todayBusinessDate } from "../../lib/business-date.js";
import { prisma } from "../../lib/prisma.js";
import type { Permission } from "../../lib/permissions.js";
import type { PayrollStatus } from "../../generated/prisma/enums.js";
import type { StaffListQuery } from "../staff/staff.schema.js";
import { summarizeAttendance } from "../employees/check-in.service.js";
import type { PayrollAmounts, PayrollTransition } from "./payroll.schema.js";

export const PAYROLL_WORKFLOW = {
    review: { from: "DRAFT", to: "REVIEWED", permission: "payroll.manage", label: "Reviewed" },
    reopen: { from: "REVIEWED", to: "DRAFT", permission: "payroll.manage", label: "Reopened" },
    approve: { from: "REVIEWED", to: "APPROVED", permission: "payroll.approve", label: "Approved" },
    pay: { from: "APPROVED", to: "PAID", permission: "payroll.pay", label: "Recorded payment for" },
} as const satisfies Record<PayrollTransition["action"], { from: PayrollStatus; to: PayrollStatus; permission: Permission; label: string }>;

const employeeFields = { id: true, name: true, department: true, designation: true } satisfies Prisma.EmployeeSelect;

export async function listPayrollEmployees(organizationId: string, { search, page, pageSize }: StaffListQuery, month: string) {
    const contains = { contains: search, mode: "insensitive" } as const;
    const where: Prisma.EmployeeWhereInput = {
        organizationId,
        ...(search ? { OR: [{ name: contains }, { department: contains }, { designation: contains }] } : {}),
    };
    const monthStart = `${month}-01`;
    const start = calendarDate(monthStart);
    const end = new Date(start);
    end.setUTCMonth(end.getUTCMonth() + 1);
    const monthEnd = end.toISOString().slice(0, 10);
    const today = todayBusinessDate();
    const [total, data] = await prisma.$transaction([
        prisma.employee.count({ where }),
        prisma.employee.findMany({
            where,
            select: {
                ...employeeFields,
                payrollMonths: { where: { month }, select: { status: true } },
                attendance: { where: { date: { gte: start, lt: end } }, select: { date: true, status: true } },
                checkInPeriods: {
                    where: { startDate: { lt: end }, OR: [{ endDate: null }, { endDate: { gt: start } }] },
                    select: { startDate: true, endDate: true },
                },
            },
            orderBy: [{ name: "asc" }, { id: "asc" }],
            skip: (page - 1) * pageSize,
            take: pageSize,
        }),
    ]);
    return {
        data: data.map(({ payrollMonths, attendance, checkInPeriods, ...employee }) => {
            return {
                ...employee,
                payrollStatus: payrollMonths[0]?.status ?? null,
                attendance: summarizeAttendance(attendance, checkInPeriods, monthStart, monthEnd, today),
            };
        }),
        pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    };
}

async function payrollEmployee(organizationId: string, employeeId: string) {
    const employee = await prisma.employee.findUnique({
        where: { id: employeeId, organizationId },
        select: { ...employeeFields, organization: { select: { name: true } } },
    });
    if (!employee) throw new AppError(404, "Employee not found.");
    const { organization, ...profile } = employee;
    return { ...profile, hotelName: organization.name };
}

function formatAmounts({ baseSalary, allowances, deductions }: PayrollAmounts) {
    const gross = baseSalary.plus(allowances);
    return {
        baseSalary: baseSalary.toFixed(2),
        allowances: allowances.toFixed(2),
        deductions: deductions.toFixed(2),
        grossPay: gross.toFixed(2),
        netPay: gross.minus(deductions).toFixed(2),
    };
}

function formatPayslip(saved: EmployeePayrollMonth) {
    const { month, hotelName, employeeName, department, designation, status, revision, paymentReference } = saved;
    return {
        month, hotelName, employeeName, department, designation, status, revision, paymentReference,
        reviewedAt: saved.reviewedAt?.toISOString() ?? null,
        approvedAt: saved.approvedAt?.toISOString() ?? null,
        paidAt: saved.paidAt?.toISOString() ?? null,
        ...formatAmounts(saved),
    };
}

export async function getEmployeePayroll(organizationId: string, employeeId: string, month: string) {
    const employee = await payrollEmployee(organizationId, employeeId);
    const saved = await prisma.employeePayrollMonth.findUnique({ where: { employeeId_month: { employeeId, month } } });
    if (saved) return { employee, payslip: formatPayslip(saved), previous: null, configuredSalary: null };
    const monthEnd = calendarDate(`${month}-01`);
    monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1);
    const [previous, salary] = await Promise.all([
        prisma.employeePayrollMonth.findFirst({
            where: { employeeId, month: { lt: month } },
            orderBy: { month: "desc" },
            select: { month: true, baseSalary: true, allowances: true, deductions: true },
        }),
        prisma.employeeSalary.findFirst({
            where: { employeeId, effectiveDate: { lt: monthEnd } },
            orderBy: { effectiveDate: "desc" },
        }),
    ]);
    return {
        employee, payslip: null,
        previous: previous ? { month: previous.month, ...formatAmounts(previous) } : null,
        configuredSalary: salary ? salary.baseSalary.toFixed(2) : null,
    };
}

export async function saveEmployeePayroll(
    organizationId: string, employeeId: string, month: string, amounts: PayrollAmounts, revision?: number,
) {
    const { name, department, designation, hotelName } = await payrollEmployee(organizationId, employeeId);
    if (revision === undefined) {
        try {
            const created = await prisma.employeePayrollMonth.create({
                data: { employeeId, month, ...amounts, employeeName: name, department, designation, hotelName },
            });
            return formatPayslip(created);
        } catch (error) {
            if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
        }
    } else {
        const [saved] = await prisma.employeePayrollMonth.updateManyAndReturn({
            where: { employeeId, month, revision, status: "DRAFT" },
            data: { ...amounts, revision: { increment: 1 } },
        });
        if (saved) return formatPayslip(saved);
    }
    throw new AppError(409, "Only the latest draft can be edited. Refresh payroll and try again.");
}

function transitionDetails(transition: PayrollTransition, actorId: string) {
    const now = new Date();
    switch (transition.action) {
        case "review": return { reviewedAt: now, reviewedBy: actorId };
        case "reopen": return { reviewedAt: null, reviewedBy: null };
        case "approve": return { approvedAt: now, approvedBy: actorId };
        case "pay": return { paidAt: now, paidBy: actorId, paymentReference: transition.paymentReference };
    }
}

export async function transitionEmployeePayroll(
    organizationId: string, employeeId: string, month: string, transition: PayrollTransition, actorId: string,
) {
    await payrollEmployee(organizationId, employeeId);
    const { from, to } = PAYROLL_WORKFLOW[transition.action];
    const [saved] = await prisma.employeePayrollMonth.updateManyAndReturn({
        where: { employeeId, month, revision: transition.revision, status: from },
        data: { status: to, revision: { increment: 1 }, ...transitionDetails(transition, actorId) },
    });
    if (saved) return { payslip: formatPayslip(saved), changed: true };

    const current = await prisma.employeePayrollMonth.findUnique({ where: { employeeId_month: { employeeId, month } } });
    if (!current) throw new AppError(404, "Save a payroll draft for this month first.");
    if (current.status === to && current.revision === transition.revision + 1 &&
        (transition.action !== "pay" || transition.paymentReference === current.paymentReference)) {
        return { payslip: formatPayslip(current), changed: false };
    }
    throw new AppError(409, "Payroll has changed or this action is unavailable. Refresh payroll and try again.");
}
