import { z } from "zod";

export const sendOwnerInvitationSchema = z.object({
    email: z.email().transform((email) => email.trim().toLowerCase()),
});

export const createOrganizationSchema = z.object({
    token: z.string().min(1, "Missing invitation token"),
    name: z.string().min(2, "Enter a hotel or organization name"),
    city: z.string().min(1, "Enter a city"),
    address: z.string().min(4, "Enter an address"),
    phone: z
        .string()
        .trim()
        .regex(/^(?:\+?88)?01[3-9]\d{8}$/, "Enter a Bangladeshi mobile number like 01712345678")
        .optional(),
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
    pageSize: z.coerce.number().int().min(1).max(200).default(25),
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

const nullableText = (max: number) =>
    z.preprocess(
        (v) => (typeof v === "string" && v.trim() === "" ? null : v),
        z.string().trim().max(max).nullable().optional(),
    );

export const updatePlatformSettingsSchema = z.object({
    trialDays: z.number().int().min(0).max(90).optional(),
    graceDays: z.number().int().min(0).max(30).optional(),
    reminderDays: z.number().int().min(0).max(30).optional(),
    starterPrice: money.optional(),
    professionalPrice: money.optional(),
    enterprisePrice: money.optional(),
    bkashNumber: z.preprocess(
        (v) => (typeof v === "string" && v.trim() === "" ? null : v),
        z
            .string()
            .trim()
            .regex(/^(?:\+?88)?01[3-9]\d{8}$/, "Enter a Bangladeshi mobile number like 01712345678")
            .nullable()
            .optional(),
    ),
    bkashAccountType: z.enum(["Personal", "Agent", "Merchant"]).optional(),
    paymentInstructions: nullableText(1000),
    supportPhone: nullableText(30),
    supportEmail: z.preprocess(
        (v) => (typeof v === "string" && v.trim() === "" ? null : v),
        z.string().trim().email("Enter a valid email").nullable().optional(),
    ),
    announcement: nullableText(300),
    allowSelfSignup: z.boolean().optional(),
});

export type UpdatePlatformSettingsInput = z.infer<typeof updatePlatformSettingsSchema>;
