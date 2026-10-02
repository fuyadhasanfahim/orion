import { z } from "zod";

export const sendOwnerInvitationSchema = z.object({
    email: z.email().transform((email) => email.trim().toLowerCase()),
});

export const createOrganizationSchema = z.object({
    token: z.string().min(1, "Missing invitation token"),
    name: z.string().min(2, "Enter a hotel or organization name"),
    city: z.string().min(1, "Enter a city"),
    address: z.string().min(4, "Enter an address"),
});

export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;

export const organizationIdParamSchema = z.object({
    organizationId: z.string().min(1, "Missing organization id"),
});

export const invitationIdParamSchema = z.object({
    invitationId: z.string().min(1, "Missing invitation id"),
});

export const editOwnerInvitationSchema = z.object({
    email: z.email().transform((email) => email.trim().toLowerCase()),
});

const page = {
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
};

export const userListQuerySchema = z.object({
    ...page,
    search: z.string().trim().max(200).optional(),
});

export const platformActivityQuerySchema = z.object({
    ...page,
    organizationId: z.string().min(1).optional(),
    search: z.string().trim().max(200).optional(),
});

const money = z
    .union([z.string().trim(), z.number()])
    .transform(String)
    .pipe(z.string().regex(/^\d{1,8}(\.\d{1,2})?$/, "Enter an amount with at most 2 decimals"));

export const updateSubscriptionSchema = z.object({
    plan: z.enum(["TRIAL", "STARTER", "PROFESSIONAL", "ENTERPRISE"]).optional(),
    subscriptionStatus: z.enum(["TRIALING", "ACTIVE", "PAST_DUE", "CANCELLED"]).optional(),
    monthlyFee: money.optional(),
    // Calendar date (YYYY-MM-DD); the period ends at the start of that day.
    currentPeriodEnd: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
        .nullable()
        .optional(),
});

export const recordSubscriptionPaymentSchema = z.object({
    amount: money.refine((v) => Number(v) > 0, "Amount must be more than 0"),
    method: z.enum(["CASH", "BKASH", "NAGAD", "ROCKET", "CARD", "BANK_TRANSFER"]),
    months: z.number().int().min(1).max(36),
    reference: z.string().trim().max(100).optional(),
    note: z.string().trim().max(500).optional(),
});

export type UserListQuery = z.infer<typeof userListQuerySchema>;
export type PlatformActivityQuery = z.infer<typeof platformActivityQuerySchema>;
export type UpdateSubscriptionInput = z.infer<typeof updateSubscriptionSchema>;
export type RecordSubscriptionPaymentInput = z.infer<typeof recordSubscriptionPaymentSchema>;
