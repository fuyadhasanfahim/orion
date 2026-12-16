import type { Prisma } from "../../generated/prisma/client.js";
import type { AttendanceStatus } from "../../generated/prisma/enums.js";
import { AppError } from "../../core/errors.js";
import { addBusinessDays, calendarDate, todayBusinessDate } from "../../lib/business-date.js";
import { prisma } from "../../lib/prisma.js";
import { approvedLeaveOn } from "../leave/leave.service.js";

type CheckInPeriod = { startDate: Date; endDate: Date | null };
type CheckInProfile = { id: string; membershipId: string | null; requireCheckIn: boolean; employmentStatus: string };

export function requiresCheckIn(employee: CheckInProfile): boolean {
    return employee.requireCheckIn && employee.membershipId !== null && employee.employmentStatus === "ACTIVE";
}

// Call after writing/locking the employee row, within the same transaction.
export async function syncCheckInPeriod(tx: Prisma.TransactionClient, employee: CheckInProfile) {
    const today = calendarDate(todayBusinessDate());
    const open = await tx.employeeCheckInPeriod.findFirst({
        where: { employeeId: employee.id, endDate: null },
        select: { startDate: true },
    });
    if (requiresCheckIn(employee)) {
        if (!open) {
            await tx.employeeCheckInPeriod.upsert({
                where: { employeeId_startDate: { employeeId: employee.id, startDate: today } },
                create: { employeeId: employee.id, startDate: today },
                update: { endDate: null },
            });
        }
    } else if (open) {
        await tx.employeeCheckInPeriod.update({
            where: { employeeId_startDate: { employeeId: employee.id, startDate: open.startDate } },
            data: { endDate: today },
        });
    }
}

export function summarizeAttendance(
    records: { date: Date; status: AttendanceStatus }[],
    periods: CheckInPeriod[],
    monthStart: string,
    monthEnd: string,
    today: string,
) {
    const counts = { PRESENT: 0, LATE: 0, ABSENT: 0, LEAVE: 0 };
    const recordedDays = new Set(records.map(({ date, status }) => {
        counts[status]++;
        return date.getTime();
    }));
    const end = today < monthEnd ? today : monthEnd;
    for (let day = monthStart; day < end; day = addBusinessDays(day, 1)) {
        const date = calendarDate(day);
        if (!recordedDays.has(date.getTime()) && periods.some(({ startDate, endDate }) => (
            startDate <= date && (!endDate || date < endDate)
        ))) counts.ABSENT++;
    }
    return { ...counts, PRESENT: counts.PRESENT + counts.LATE };
}

export async function getOwnCheckIn(organizationId: string, userId: string) {
    const date = calendarDate(todayBusinessDate());
    const employee = await prisma.employee.findFirst({
        where: { organizationId, membership: { userId }, requireCheckIn: true, employmentStatus: "ACTIVE" },
        select: {
            attendance: { where: { date }, select: { status: true } },
            leaveRequests: { where: approvedLeaveOn(date), take: 1, select: { id: true } },
        },
    });
    if (employee?.leaveRequests.length) return { required: true, status: "LEAVE" as const };
    return { required: employee !== null, status: employee?.attendance[0]?.status ?? null };
}

export async function checkInEmployee(organizationId: string, userId: string) {
    return prisma.$transaction(async (tx) => {
        // Lock the same row used by employee edits and membership removal.
        const [employee] = await tx.$queryRaw<{ id: string }[]>`
            SELECT e."id" FROM "employee" e
            JOIN "organization_membership" m ON m."id" = e."membershipId"
            WHERE e."organizationId" = ${organizationId} AND m."userId" = ${userId}
              AND e."requireCheckIn" AND e."employmentStatus" = 'ACTIVE'
            FOR UPDATE OF e
        `;
        if (!employee) throw new AppError(403, "Check-in is unavailable for this employee.");
        const employeeId = employee.id;
        const checkedInAt = new Date();
        const date = calendarDate(todayBusinessDate(checkedInAt));
        if (await tx.employeeLeaveRequest.findFirst({ where: { employeeId, ...approvedLeaveOn(date) }, select: { id: true } })) {
            return { status: "LEAVE" as const };
        }
        return tx.employeeAttendance.upsert({
            where: { employeeId_date: { employeeId, date } },
            create: { employeeId, date, status: "PRESENT", checkedInAt },
            update: {},
            select: { status: true },
        });
    });
}
