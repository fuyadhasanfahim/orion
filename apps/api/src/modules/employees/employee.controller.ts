import { Controller, Get, Patch, Post, Put, Req } from "@nestjs/common";
import type { Request } from "express";
import { UseRequestGuards } from "../../core/request-guards.js";
import { todayBusinessDate } from "../../lib/business-date.js";
import { logActivity } from "../../lib/activity.js";
import { requireSession } from "../../middlewares/require-session.js";
import { requireStaffCapacity } from "../../middlewares/require-plan.js";
import {
    requireStaffInvitationAccess,
    requireStaffManage,
    requireTenantContext,
    hasPermission,
    requirePermission,
    type TenantScopedRequest,
} from "../../middlewares/require-tenant-context.js";
import { staffIdParamSchema, staffListQuerySchema } from "../staff/staff.schema.js";
import { inviteStaffMember } from "../staff/staff.service.js";
import { calendarDateSchema } from "../reservations/reservation.schema.js";
import { attendanceInputSchema, createEmployeeSchema, employeeInputSchema, employeeInviteSchema } from "./employee.schema.js";
import { createEmployee, getEmployeeAttendance, listAttendance, listEmployees, prepareEmployeeInvitation, saveEmployeeAttendance, updateEmployee } from "./employee.service.js";

@Controller("api/employees")
@UseRequestGuards(requireSession, requireTenantContext, requireStaffManage)
export class EmployeeController {
    @Get()
    async list(@Req() req: Request) {
        const { organizationId, access } = (req as TenantScopedRequest).tenant;
        return listEmployees(organizationId, staffListQuerySchema.parse(req.query), hasPermission(access, "payroll.view"));
    }

    @Post()
    async create(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const input = createEmployeeSchema.parse(req.body);
        const profile = await createEmployee(organizationId, input);
        await logActivity(req, {
            action: "team.employee_created",
            category: "team",
            entityId: profile.id,
            summary: `Created an employee profile for ${profile.name}`,
        });
        return profile;
    }

    @Patch(":id")
    async update(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = staffIdParamSchema.parse(req.params);
        const input = employeeInputSchema.parse(req.body);
        if (input.salary) requirePermission("payroll.manage")(req);
        const profile = await updateEmployee(organizationId, id, input);
        await logActivity(req, {
            action: "team.employee_updated",
            category: "team",
            entityId: id,
            summary: `Updated the employee profile for ${profile.name}`,
        });
        return profile;
    }

    @Get("attendance")
    async listAttendance(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const day = calendarDateSchema.optional().parse(req.query.date) ?? todayBusinessDate();
        return listAttendance(organizationId, staffListQuerySchema.parse(req.query), day);
    }

    @Get(":id/attendance/:date")
    attendance(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = staffIdParamSchema.parse(req.params);
        return getEmployeeAttendance(organizationId, id, calendarDateSchema.parse(req.params.date));
    }

    @Put(":id/attendance/:date")
    async recordAttendance(@Req() req: Request) {
        const { organizationId } = (req as TenantScopedRequest).tenant;
        const { id } = staffIdParamSchema.parse(req.params);
        const day = calendarDateSchema.parse(req.params.date);
        const input = attendanceInputSchema.parse(req.body);
        const saved = await saveEmployeeAttendance(organizationId, id, day, input);
        await logActivity(req, {
            action: "team.attendance_updated",
            category: "team",
            entityId: id,
            summary: input.status ? `Recorded attendance for ${day}` : `Cleared attendance for ${day}`,
        });
        return saved;
    }

    @Post(":id/invitations")
    @UseRequestGuards(requireStaffInvitationAccess, requireStaffCapacity)
    async invite(@Req() req: Request) {
        const { tenant: { organizationId }, session: { userId } } = req as TenantScopedRequest;
        const { id } = staffIdParamSchema.parse(req.params);
        const input = employeeInviteSchema.parse(req.body);
        const profile = await prepareEmployeeInvitation(organizationId, id, input);
        const { email, role } = input;
        await inviteStaffMember(organizationId, userId, { email, role });
        await logActivity(req, {
            action: "team.invited",
            category: "team",
            entityId: id,
            summary: `Invited ${profile.name} as ${role.toLowerCase()}`,
        });
        return { message: "Invitation sent" };
    }
}
