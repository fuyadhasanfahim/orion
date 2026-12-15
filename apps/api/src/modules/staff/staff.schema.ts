import { z } from "zod";

// Mirrors guest.schema.ts's pagination convention exactly — same defaults,
// same cap.
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

export const staffListQuerySchema = z.object({
    search: z.string().trim().max(200).optional(),
    page: z.coerce.number().int().min(1).optional().default(1),
    pageSize: z.coerce
        .number()
        .int()
        .min(1)
        .max(MAX_PAGE_SIZE)
        .optional()
        .default(DEFAULT_PAGE_SIZE),
});

// This is the User id (OrganizationMembership.userId) — a staff member's
// identity is the User row, the membership is just the org<->user link.
export const staffIdParamSchema = z.object({
    id: z.string().min(1, "Missing staff id"),
});

// Deliberately NOT the full TenantRole enum — OWNER/ADMIN are excluded on
// purpose. Inviting someone straight into an OWNER/ADMIN role would be a
// privilege-escalation path with no promotion flow to justify it (see
// staff-invitation-dialog.tsx for the matching frontend restriction). This
// is enforced here, server-side, not just hidden in the UI.
export const staffInvitableRoleSchema = z.enum([
    "MANAGER",
    "RECEPTIONIST",
    "HOUSEKEEPER",
    "ACCOUNTANT",
    "MAINTENANCE",
]);

export const inviteStaffSchema = z.object({
    email: z.email().transform((email) => email.trim().toLowerCase()),
    role: staffInvitableRoleSchema,
});

// Roles a staff member can be moved to. OWNER is never assignable; ADMIN is,
// but only by the owner (enforced in staff.service.ts).
export const updateStaffRoleSchema = z.object({
    role: z.enum(["ADMIN", "MANAGER", "RECEPTIONIST", "HOUSEKEEPER", "ACCOUNTANT", "MAINTENANCE"]),
});

export type UpdateStaffRoleInput = z.infer<typeof updateStaffRoleSchema>;
export type StaffListQuery = z.infer<typeof staffListQuerySchema>;
export type InviteStaffInput = z.infer<typeof inviteStaffSchema>;

// ALL is a distinct value, not the absence of a filter — same convention as
// the Housekeeping status filter (housekeeping.schema.ts).
export const invitationStatusFilterSchema = z.enum([
    "ALL",
    "PENDING",
    "ACCEPTED",
    "EXPIRED",
    "REVOKED",
]);

export const staffInvitationListQuerySchema = z.object({
    search: z.string().trim().max(200).optional(),
    status: invitationStatusFilterSchema.optional(),
    page: z.coerce.number().int().min(1).optional().default(1),
    pageSize: z.coerce
        .number()
        .int()
        .min(1)
        .max(MAX_PAGE_SIZE)
        .optional()
        .default(DEFAULT_PAGE_SIZE),
});

export type InvitationStatusFilter = z.infer<typeof invitationStatusFilterSchema>;
export type StaffInvitationListQuery = z.infer<typeof staffInvitationListQuerySchema>;

export const invitationIdParamSchema = z.object({
    id: z.string().min(1, "Missing invitation id"),
});
