import type { AttendanceStatus } from "../../generated/prisma/enums.js";
import { Prisma } from "../../generated/prisma/client.js";
import { AppError } from "../../core/errors.js";
import { prisma } from "../../lib/prisma.js";
import { normalizeBangladeshPhone } from "../../lib/phone.js";
import { calendarDate, todayBusinessDate } from "../../lib/business-date.js";
import type { StaffListQuery } from "../staff/staff.schema.js";
import { approvedLeaveOn } from "../leave/leave.service.js";
import { requiresCheckIn, syncCheckInPeriod } from "./check-in.service.js";
import type { AttendanceInput, EmployeeInput, EmployeeInviteInput } from "./employee.schema.js";

const profileFields = {
    id: true,
    name: true,
    email: true,
    department: true,
    designation: true,
    mobile: true,
    employmentStatus: true,
    membershipId: true,
    requireCheckIn: true,
} satisfies Prisma.EmployeeSelect;

export async function linkEmployeeAccount(
    tx: Prisma.TransactionClient,
    membership: { id: string; organizationId: string },
    user: { name: string; email: string },
) {
    if (await tx.employee.findUnique({ where: { membershipId: membership.id }, select: { id: true } })) return;
    const { organizationId, id: membershipId } = membership;
    const { email, name } = user;
    const employee = await tx.employee.upsert({
        where: { organizationId_email: { organizationId, email } },
        create: { organizationId, membershipId, email, name },
        update: {},
        select: { id: true, membershipId: true },
    });
    if (employee.membershipId === membershipId) return;
    const linked = await tx.employee.updateMany({
        where: { id: employee.id, membershipId: null, email },
        data: { membershipId },
    });
    if (linked.count) {
        const profile = await tx.employee.findUniqueOrThrow({ where: { id: employee.id }, select: profileFields });
        await syncCheckInPeriod(tx, profile);
    } else {
        await tx.employee.create({ data: { organizationId, membershipId, name } });
    }
}

function pendingInvitations(organizationId: string) {
    return {
        organizationId,
        type: "TENANT_MEMBER",
        status: "PENDING",
        expiresAt: { gte: new Date() },
    } satisfies Prisma.InvitationWhereInput;
}

export async function listEmployees(organizationId: string, { search, page, pageSize }: StaffListQuery, includeSalary = false) {
    const contains = { contains: search, mode: "insensitive" } as const;
    const mobile = search && normalizeBangladeshPhone(search);
    const where: Prisma.EmployeeWhereInput = {
        organizationId,
        ...(search ? { OR: [
            { name: contains }, { email: contains }, { department: contains }, { designation: contains },
            { mobile: mobile ? { equals: mobile } : contains },
        ] } : {}),
    };
    const [total, profiles] = await prisma.$transaction([
        prisma.employee.count({ where }),
        prisma.employee.findMany({
            where,
            select: {
                ...profileFields,
                attendance: { where: { date: calendarDate(todayBusinessDate()) }, select: { status: true } },
                membership: { select: { userId: true, role: true, user: { select: { email: true } } } },
                salaries: { orderBy: { effectiveDate: "desc" }, take: 1, select: { effectiveDate: true, baseSalary: true } },
            },
            orderBy: [{ name: "asc" }, { id: "asc" }],
            skip: (page - 1) * pageSize,
            take: pageSize,
        }),
    ]);
    const emails = profiles.flatMap(({ email, membershipId }) => email && !membershipId ? [email] : []);
    const invitations = emails.length ? await prisma.invitation.findMany({
        where: { ...pendingInvitations(organizationId), email: { in: emails } },
        select: { email: true },
    }) : [];
    const invited = new Set(invitations.map(({ email }) => email));
    return {
        data: profiles.map(({ membershipId, membership, salaries, attendance, ...profile }) => ({
            ...profile,
            hasSalary: salaries.length > 0,
            attendanceStatus: attendance[0]?.status ?? null,
            account: membership ? { id: membership.userId, role: membership.role, email: membership.user.email } : null,
            ...(includeSalary && salaries[0] ? { salary: {
                effectiveDate: salaries[0].effectiveDate.toISOString().slice(0, 10),
                baseSalary: salaries[0].baseSalary.toFixed(2),
            } } : {}),
            accountStatus: membershipId ? "LINKED" : profile.email && invited.has(profile.email) ? "INVITED" : "NONE",
        })),
        pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    };
}

export async function createEmployee(organizationId: string, { salary, ...input }: EmployeeInput) {
    try {
        return await prisma.employee.create({
            data: { organizationId, ...input, ...(salary ? { salaries: { create: salary } } : {}) },
            select: profileFields,
        });
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            throw new AppError(409, "An employee already uses this email at this hotel.");
        }
        throw error;
    }
}

export async function updateEmployee(organizationId: string, id: string, { salary, ...input }: EmployeeInput) {
    const profile = await getEmployee(organizationId, id);
    if (input.email !== profile.email && profile.email && await prisma.invitation.findFirst({
        where: { ...pendingInvitations(organizationId), email: profile.email },
        select: { id: true },
    })) {
        throw new AppError(409, "Revoke the pending invitation before changing this employee's email.");
    }
    try {
        return await prisma.$transaction(async (tx) => {
            const updated = await tx.employee.update({
                where: { id, organizationId },
                data: {
                    ...input,
                    ...(salary ? { salaries: { upsert: {
                        where: { employeeId_effectiveDate: { employeeId: id, effectiveDate: salary.effectiveDate } },
                        create: salary,
                        update: { baseSalary: salary.baseSalary },
                    } } } : {}),
                },
                select: profileFields,
            });
            await syncCheckInPeriod(tx, updated);
            return updated;
        });
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            throw new AppError(409, "An employee already uses this email at this hotel.");
        }
        throw error;
    }
}

export async function prepareEmployeeInvitation(organizationId: string, id: string, { email, salary, requireCheckIn }: EmployeeInviteInput) {
    const profile = await getEmployee(organizationId, id);
    if (profile.membershipId) throw new AppError(409, "This employee already has an account at this hotel.");

    const pending = await prisma.invitation.findFirst({
        where: { ...pendingInvitations(organizationId), email: { in: profile.email ? [profile.email, email] : [email] } },
        select: { id: true },
    });
    if (pending) throw new AppError(409, "An invitation is already pending. You can resend it from Invitations.");

    const configured = await prisma.employeeSalary.count({ where: { employeeId: id } });
    if (!configured && !salary) throw new AppError(422, "Set a base salary before inviting this employee.");
    try {
        if (email !== profile.email || (!configured && salary) || requireCheckIn !== undefined) {
            await prisma.employee.update({
                where: { id, organizationId, email: profile.email, AND: [{ membershipId: null }] },
                data: {
                    email,
                    requireCheckIn,
                    ...(!configured && salary ? { salaries: { create: salary } } : {}),
                },
            });
        }
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError) {
            if (error.code === "P2002") throw new AppError(409, "This email or salary is already in use. Refresh the employee profile.");
            if (error.code === "P2025") throw new AppError(409, "This employee changed. Refresh the employee profile.");
        }
        throw error;
    }
    return profile;
}

const attendanceFields = { status: true, checkedInAt: true } satisfies Prisma.EmployeeAttendanceSelect;

function attendanceOnDay(record: { status: AttendanceStatus; checkedInAt: Date | null } | undefined, automatic: boolean, approvedLeave = false) {
    return {
        status: approvedLeave ? "LEAVE" as const : record?.status ?? (automatic ? "ABSENT" as const : null),
        checkedInAt: approvedLeave ? null : record?.checkedInAt?.toISOString() ?? null,
        automatic: !approvedLeave && !record && automatic,
        approvedLeave,
    };
}

function checkInRequiredOn(date: Date) {
    return { startDate: { lte: date }, OR: [{ endDate: null }, { endDate: { gt: date } }] };
}

export async function listAttendance(organizationId: string, { search, page, pageSize }: StaffListQuery, day: string) {
    const today = todayBusinessDate();
    const date = calendarDate(day);
    const where: Prisma.EmployeeWhereInput = {
        organizationId,
        ...(search ? { name: { contains: search, mode: "insensitive" } } : {}),
    };
    const [total, employees] = await prisma.$transaction([
        prisma.employee.count({ where }),
        prisma.employee.findMany({
            where,
            select: {
                id: true,
                name: true,
                requireCheckIn: true,
                membershipId: true,
                employmentStatus: true,
                attendance: { where: { date }, select: attendanceFields },
                leaveRequests: { where: approvedLeaveOn(date), take: 1, select: { id: true } },
                checkInPeriods: { where: checkInRequiredOn(date), take: 1, select: { startDate: true } },
            },
            orderBy: [{ name: "asc" }, { id: "asc" }],
            skip: (page - 1) * pageSize,
            take: pageSize,
        }),
    ]);

    return {
        date: day,
        data: employees.map((employee) => {
            const record = employee.attendance[0];
            const approvedLeave = employee.leaveRequests.length > 0;
            return {
                id: employee.id,
                name: employee.name,
                awaitingCheckIn: !approvedLeave && !record && day === today && requiresCheckIn(employee),
                ...attendanceOnDay(record, day < today && employee.checkInPeriods.length > 0, approvedLeave),
            };
        }),
        pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    };
}

export async function getEmployeeAttendance(organizationId: string, employeeId: string, day: string) {
    await getEmployee(organizationId, employeeId);
    const date = calendarDate(day);
    if (await prisma.employeeLeaveRequest.findFirst({ where: { employeeId, ...approvedLeaveOn(date) }, select: { id: true } })) {
        return attendanceOnDay(undefined, false, true);
    }
    const record = await prisma.employeeAttendance.findUnique({
        where: { employeeId_date: { employeeId, date } },
        select: attendanceFields,
    });
    if (record || day >= todayBusinessDate()) return attendanceOnDay(record ?? undefined, false);
    const required = await prisma.employeeCheckInPeriod.findFirst({
        where: { employeeId, ...checkInRequiredOn(date) },
        select: { employeeId: true },
    });
    return attendanceOnDay(undefined, required !== null);
}

export async function saveEmployeeAttendance(organizationId: string, employeeId: string, day: string, { status }: AttendanceInput) {
    await getEmployee(organizationId, employeeId);
    const now = new Date();
    if (day > todayBusinessDate(now)) throw new AppError(422, "Attendance cannot be recorded for a future date.");
    const date = calendarDate(day);
    if (await prisma.employeeLeaveRequest.findFirst({ where: { employeeId, ...approvedLeaveOn(date) }, select: { id: true } })) {
        throw new AppError(409, "This date is covered by approved leave.");
    }
    if (status === null) {
        await prisma.employeeAttendance.deleteMany({ where: { employeeId, date } });
    } else {
        const checkedInAt = status === "PRESENT" ? now : null;
        await prisma.$transaction(async (tx) => {
            const record = await tx.employeeAttendance.upsert({
                where: { employeeId_date: { employeeId, date } },
                create: { employeeId, date, status, checkedInAt },
                update: { status },
                select: { checkedInAt: true },
            });
            if (checkedInAt && !record.checkedInAt) {
                await tx.employeeAttendance.updateMany({
                    where: { employeeId, date, checkedInAt: null },
                    data: { checkedInAt },
                });
            }
        });
    }
    return { status };
}

export async function getEmployee(organizationId: string, id: string) {
    const profile = await prisma.employee.findUnique({ where: { id, organizationId }, select: profileFields });
    if (!profile) throw new AppError(404, "Employee not found.");
    return profile;
}
