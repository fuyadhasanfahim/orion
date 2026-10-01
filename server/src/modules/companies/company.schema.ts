import { z } from "zod";
import { moneySchema, paymentMethodSchema, voidSchema } from "../billing/billing.schema.js";

const optionalText = (max: number) =>
    z.preprocess(
        (v) => (typeof v === "string" && v.trim() === "" ? null : v),
        z.string().trim().max(max).nullable().optional(),
    );

const companyFields = z.object({
    name: z.string().trim().min(1, "Enter the company name").max(200),
    contactName: optionalText(200),
    phone: optionalText(30),
    email: z.preprocess(
        (v) => (typeof v === "string" && v.trim() === "" ? null : v),
        z.string().trim().email("Enter a valid email").nullable().optional(),
    ),
    address: optionalText(500),
    // Blank = no limit.
    creditLimit: z.preprocess((v) => (v === "" ? null : v), moneySchema.nullable().optional()),
    notes: optionalText(1000),
    active: z.boolean().optional(),
});

export const createCompanySchema = companyFields;
export const updateCompanySchema = companyFields.partial();

export const companyIdParamSchema = z.object({ id: z.string().min(1) });
export const companyPaymentParamSchema = z.object({
    id: z.string().min(1),
    paymentId: z.string().min(1),
});

export const companyPaymentSchema = z.object({
    method: paymentMethodSchema,
    amount: moneySchema.refine((v) => Number(v) > 0, "Amount must be more than 0"),
    reference: z.string().trim().max(100).optional(),
    note: z.string().trim().max(500).optional(),
});

export { voidSchema };

export type CreateCompanyInput = z.infer<typeof createCompanySchema>;
export type UpdateCompanyInput = z.infer<typeof updateCompanySchema>;
export type CompanyPaymentInput = z.infer<typeof companyPaymentSchema>;
