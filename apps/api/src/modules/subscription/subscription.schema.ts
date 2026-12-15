import { z } from "zod";
import { PAID_PLANS } from "../../lib/plans.js";

const money = z
    .union([z.string().trim(), z.number()])
    .transform(String)
    .pipe(z.string().regex(/^\d{1,8}(\.\d{1,2})?$/, "Enter an amount with at most 2 decimals"))
    .refine((v) => Number(v) > 0, "Amount must be more than 0");

const optionalText = (max: number) =>
    z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.string().trim().max(max).optional());

export const submitPaymentRequestSchema = z.object({
    plan: z.enum(PAID_PLANS),
    months: z.union([z.literal(1), z.literal(3), z.literal(6), z.literal(12)]),
    method: z.enum(["BKASH", "NAGAD", "ROCKET", "BANK_TRANSFER"]),
    amount: money,
    // bKash TrxIDs are 10 letters/digits; bank references vary.
    reference: z
        .string()
        .trim()
        .min(4, "Enter the transaction ID")
        .max(40)
        .regex(/^[A-Za-z0-9\s-]+$/, "Use only the letters and digits of the transaction ID"),
    senderNumber: optionalText(20),
    note: optionalText(500),
});

export const paymentRequestIdParamSchema = z.object({ id: z.string().min(1) });

export const paymentRequestListQuerySchema = z.object({
    status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
});

export const approvePaymentRequestSchema = z.object({
    // What actually arrived, if it differs from what the hotel declared.
    amount: money.optional(),
    note: optionalText(500),
});

export const rejectPaymentRequestSchema = z.object({
    reason: z.string().trim().min(3, "Tell the hotel why").max(500),
});

export type SubmitPaymentRequestInput = z.infer<typeof submitPaymentRequestSchema>;
