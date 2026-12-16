import type { Prisma } from "../../generated/prisma/client.js";
import { AppError } from "../../core/errors.js";
import { calendarDate } from "../../lib/business-date.js";
import { prisma } from "../../lib/prisma.js";
import type { LeaveDecision, LeaveRequestInput } from "./leave.schema.js";

type Actor = { userId: string; userName: string };

const employeeOption = { id: true, name: true, department: true } satisfies Prisma.EmployeeSelect;
const requestDetails = {
    id: true,
    employee: { select: employeeOption },
    type: true,
    startDate: true,
    endDate: true,
    subject: true,
    description: true,
    status: true,
    submittedByName: true,
    submittedAt: true,
    decidedByName: true,
    decidedAt: true,
} satisfies Prisma.EmployeeLeaveRequestSelect;

export async function listLeave(
    organizationId: string,
    userId: string,
    canApplyForOthers: boolean,
    canApprove: boolean,
) {
    const ownProfile = {
        organizationId,
        membership: { userId },
        employmentStatus: { not: "INACTIVE" },
    } as const;
    const [ownEmployee, employees, requests] = await Promise.all([
        prisma.employee.findFirst({ where: ownProfile, select: employeeOption }),
        canApplyForOthers
            ? prisma.employee.findMany({
                  where: { organizationId, employmentStatus: { not: "INACTIVE" } },
                  select: employeeOption,
                  orderBy: [{ name: "asc" }, { id: "asc" }],
              })
            : [],
        prisma.employeeLeaveRequest.findMany({
            where: {
                employee: { organizationId },
                ...(canApprove
                    ? {}
                    : {
                          OR: [{ employee: { membership: { userId } } }, { submittedById: userId }],
                      }),
            },
            select: requestDetails,
            orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
        }),
    ]);
    return { ownEmployee, employees, requests };
}

export async function submitLeave(organizationId: string, actor: Actor, input: LeaveRequestInput) {
    const { employeeId, startDate: firstDay, endDate: lastDay, ...details } = input;
    const startDate = calendarDate(firstDay);
    const endDate = calendarDate(lastDay);
    const where = {
        organizationId,
        employmentStatus: { not: "INACTIVE" as const },
        ...(employeeId ? { id: employeeId } : { membership: { userId: actor.userId } }),
    };
    return prisma.$transaction(async (tx) => {
        const employee = await tx.employee.findFirst({ where, select: { id: true } });
        if (!employee) {
            if (employeeId) throw new AppError(404, "Employee not found or inactive.");
            throw new AppError(403, "An active employee profile is required to apply for leave.");
        }
        // Serialize submissions for one employee so overlapping requests can't both be accepted.
        await tx.$queryRaw`SELECT "id" FROM "employee" WHERE "id" = ${employee.id} FOR UPDATE`;
        if (
            !(await tx.employee.findFirst({
                where: { ...where, id: employee.id },
                select: { id: true },
            }))
        ) {
            throw new AppError(409, "The employee profile changed. Refresh and try again.");
        }
        const overlap = await tx.employeeLeaveRequest.findFirst({
            where: {
                employeeId: employee.id,
                status: { in: ["PENDING", "APPROVED"] },
                startDate: { lte: endDate },
                endDate: { gte: startDate },
            },
            select: { id: true },
        });
        if (overlap)
            throw new AppError(
                409,
                "A pending or approved leave request already covers part of these dates.",
            );
        return tx.employeeLeaveRequest.create({
            data: {
                ...details,
                employeeId: employee.id,
                startDate,
                endDate,
                submittedById: actor.userId,
                submittedByName: actor.userName,
            },
            select: requestDetails,
        });
    });
}

export async function decideLeave(
    organizationId: string,
    actor: Actor,
    id: string,
    status: LeaveDecision,
) {
    const where = { id, employee: { organizationId } };
    const { count } = await prisma.employeeLeaveRequest.updateMany({
        where: { ...where, status: "PENDING" },
        data: {
            status,
            decidedAt: new Date(),
            decidedById: actor.userId,
            decidedByName: actor.userName,
        },
    });
    if (!count) {
        if (!(await prisma.employeeLeaveRequest.findFirst({ where, select: { id: true } }))) {
            throw new AppError(404, "Leave request not found.");
        }
        throw new AppError(409, "This leave request has already been decided.");
    }
    return { status };
}

export async function pendingLeaveSummary(organizationId: string) {
    const where = { employee: { organizationId }, status: "PENDING" } as const;
    const [count, latest] = await prisma.$transaction(
        [
            prisma.employeeLeaveRequest.count({ where }),
            prisma.employeeLeaveRequest.findFirst({
                where,
                orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
                select: { id: true },
            }),
        ],
        { isolationLevel: "RepeatableRead" },
    );
    return { count, latestId: latest?.id };
}

export function approvedLeaveOn(date: Date) {
    return { status: "APPROVED" as const, startDate: { lte: date }, endDate: { gte: date } };
}
