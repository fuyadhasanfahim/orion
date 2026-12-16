import { Prisma, type OperatingExpense } from "../../generated/prisma/client.js";
import { AppError } from "../../core/errors.js";
import { addBusinessDays, businessDayStart, calendarDate, todayBusinessDate } from "../../lib/business-date.js";
import { prisma } from "../../lib/prisma.js";
import type { ReportRange } from "../reports/reports.schema.js";
import { getAccountingReceivables } from "../stats/stats.service.js";
import type { ExpenseInput } from "./accounting.schema.js";

const ZERO = new Prisma.Decimal(0);

function expenseWindow(organizationId: string, range: ReportRange) {
    return { organizationId, paidOn: { gte: calendarDate(range.from), lte: calendarDate(range.to) } };
}

export async function getAccountingOverview(organizationId: string, range: ReportRange) {
    const period = { gte: businessDayStart(range.from), lt: businessDayStart(addBusinessDays(range.to, 1)) };
    const [invoices, payments, companyPayments, outstanding, expenses, payroll] = await Promise.all([
        prisma.invoice.aggregate({
            where: { organizationId, voidedAt: null, issuedAt: period },
            _sum: { total: true, vatAmount: true },
        }),
        prisma.payment.groupBy({
            by: ["type"],
            where: { organizationId, method: { not: "CITY_LEDGER" }, voidedAt: null, receivedAt: period },
            _sum: { amount: true },
        }),
        prisma.companyPayment.aggregate({
            where: { organizationId, voidedAt: null, receivedAt: period },
            _sum: { amount: true },
        }),
        getAccountingReceivables(organizationId),
        prisma.operatingExpense.aggregate({ where: expenseWindow(organizationId, range), _sum: { amount: true } }),
        prisma.employeePayrollMonth.groupBy({
            by: ["month"],
            where: { employee: { organizationId }, status: "PAID", paidAt: period },
            _sum: { baseSalary: true, allowances: true, deductions: true },
            _count: { _all: true },
            orderBy: { month: "desc" },
        }),
    ]);

    const guestPayments = payments.find(({ type }) => type === "PAYMENT")?._sum.amount ?? ZERO;
    const refunds = payments.find(({ type }) => type === "REFUND")?._sum.amount ?? ZERO;
    const companyCollections = companyPayments._sum.amount ?? ZERO;
    const payrollTotals = payroll.map(({ month, _sum, _count }) => ({
        month,
        count: _count._all,
        total: (_sum.baseSalary ?? ZERO).plus(_sum.allowances ?? ZERO).minus(_sum.deductions ?? ZERO),
    }));
    const paidPayroll = payrollTotals.reduce((sum, row) => sum.plus(row.total), ZERO);
    const operatingExpenses = expenses._sum.amount ?? ZERO;
    return {
        billedRevenue: (invoices._sum.total ?? ZERO).minus(invoices._sum.vatAmount ?? ZERO).toFixed(2),
        netCollections: guestPayments.plus(companyCollections).minus(refunds).toFixed(2),
        guestPayments: guestPayments.toFixed(2),
        companyCollections: companyCollections.toFixed(2),
        refunds: refunds.toFixed(2),
        guestOutstanding: outstanding.guestOutstanding.toFixed(2),
        companyOutstanding: outstanding.companyOutstanding.toFixed(2),
        outstanding: outstanding.guestOutstanding.plus(outstanding.companyOutstanding).toFixed(2),
        operatingExpenses: operatingExpenses.toFixed(2),
        paidPayroll: paidPayroll.toFixed(2),
        totalExpenses: operatingExpenses.plus(paidPayroll).toFixed(2),
        payroll: payrollTotals.map(({ month, count, total }) => ({ month, count, total: total.toFixed(2) })),
    };
}

function expenseRow(expense: OperatingExpense) {
    const { id, paidOn, description, category, amount, reference } = expense;
    return { id, paidOn: paidOn.toISOString().slice(0, 10), description, category, amount: amount.toFixed(2), reference };
}

export async function listOperatingExpenses(organizationId: string, range: ReportRange, page: number, pageSize: number) {
    const where = expenseWindow(organizationId, range);
    const [total, expenses] = await prisma.$transaction([
        prisma.operatingExpense.count({ where }),
        prisma.operatingExpense.findMany({
            where,
            orderBy: [{ paidOn: "desc" }, { id: "desc" }],
            skip: (page - 1) * pageSize,
            take: pageSize,
        }),
    ]);
    return { data: expenses.map(expenseRow), pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) } };
}

export async function recordOperatingExpense(organizationId: string, userId: string, input: ExpenseInput) {
    const { requestId, amount, paidOn, ...fields } = input;
    if (paidOn > todayBusinessDate()) throw new AppError(422, "The payment date cannot be in the future.");
    const data = { ...fields, organizationId, requestId, amount: new Prisma.Decimal(amount), paidOn: calendarDate(paidOn), recordedById: userId };
    try {
        const created = await prisma.operatingExpense.create({ data });
        return { expense: expenseRow(created), created: true };
    } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
        const existing = await prisma.operatingExpense.findUniqueOrThrow({ where: { organizationId_requestId: { organizationId, requestId } } });
        if (existing.recordedById !== userId || !existing.amount.equals(data.amount) ||
            existing.paidOn.getTime() !== data.paidOn.getTime() || existing.description !== data.description ||
            existing.category !== data.category || existing.reference !== data.reference) {
            throw new AppError(409, "This expense was already recorded with different details. Refresh the expense list.");
        }
        return { expense: expenseRow(existing), created: false };
    }
}
