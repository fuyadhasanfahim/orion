import { z } from "zod";
import { calendarDate } from "../../lib/business-date.js";
import { normalizeBangladeshPhone } from "../../lib/phone.js";
import { payrollMoneySchema } from "../payroll/payroll.schema.js";
import { calendarDateSchema } from "../reservations/reservation.schema.js";
import { staffInvitableRoleSchema } from "../staff/staff.schema.js";

const emailSchema = z.string().trim().max(254).pipe(z.email()).transform((email) => email.toLowerCase());
const mobileSchema = z.string().trim().max(24).transform((value, ctx) => {
    const mobile = /^[+\d\s()-]+$/.test(value) ? normalizeBangladeshPhone(value) : null;
    if (mobile) return mobile;
    ctx.addIssue({ code: "custom", message: "Enter a valid Bangladeshi mobile number." });
    return z.NEVER;
});

const salarySchema = z.object({
    baseSalary: payrollMoneySchema.refine((amount) => Number(amount) > 0, "Enter a base salary greater than zero."),
    effectiveDate: calendarDateSchema.refine((date) => date >= "1000-01-01", "Enter a valid effective date.").transform(calendarDate),
});

const requiredText = z.string().trim().min(1).max(100);
const optionalText = z.string().trim().max(100).nullish().transform((value) => value || null);

export const employeeInputSchema = z.object({
    name: z.string().trim().min(1, "Enter the employee's name").max(120),
    email: z.union([emailSchema, z.literal("")]).nullish().transform((value) => value || null),
    department: optionalText,
    designation: optionalText,
    mobile: z.union([z.literal(""), mobileSchema]).nullable().transform((value) => value || null).optional(),
    salary: salarySchema.optional(),
    requireCheckIn: z.boolean().optional(),
    employmentStatus: z.enum(["ACTIVE", "ON_LEAVE", "INACTIVE"]),
});

export const createEmployeeSchema = employeeInputSchema.extend({
    department: requiredText,
    designation: requiredText,
    mobile: mobileSchema,
    salary: salarySchema,
    employmentStatus: employeeInputSchema.shape.employmentStatus.default("ACTIVE"),
});

export const employeeInviteSchema = z.object({
    email: emailSchema,
    role: staffInvitableRoleSchema,
    requireCheckIn: z.boolean().optional(),
    salary: salarySchema.optional(),
});

export type EmployeeInput = z.infer<typeof employeeInputSchema>;
export type EmployeeInviteInput = z.infer<typeof employeeInviteSchema>;

export const attendanceInputSchema = z.object({
    status: z.enum(["PRESENT", "LATE", "ABSENT", "LEAVE"]).nullable(),
});

export type AttendanceInput = z.infer<typeof attendanceInputSchema>;
