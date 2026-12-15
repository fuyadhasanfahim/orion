import { z } from "zod";
import { calendarDateSchema } from "../reservations/reservation.schema.js";

// Money crosses the API as a decimal string and is never turned into a float
// server-side — Prisma.Decimal takes the validated string as-is. Numbers are
// accepted for convenience but must also stringify to ≤ 2 decimals.
export const moneySchema = z
    .union([z.string().trim(), z.number()])
    .transform(String)
    .pipe(z.string().regex(/^\d{1,10}(\.\d{1,2})?$/, "Enter an amount with at most 2 decimals"));

const positiveMoneySchema = moneySchema.refine((v) => Number(v) > 0, "Amount must be more than 0");

export const reservationIdParamSchema = z.object({ id: z.string().min(1) });
export const chargeParamSchema = z.object({ id: z.string().min(1), chargeId: z.string().min(1) });
export const paymentParamSchema = z.object({ id: z.string().min(1), paymentId: z.string().min(1) });
export const invoiceIdParamSchema = z.object({ id: z.string().min(1) });

export const chargeCategorySchema = z.enum([
    "FOOD_BEVERAGE",
    "LAUNDRY",
    "MINIBAR",
    "EXTRA_BED",
    "TRANSPORT",
    "OTHER",
]);

export const createChargeSchema = z.object({
    category: chargeCategorySchema,
    description: z.string().trim().min(1, "Enter a description").max(200),
    quantity: z.number().int().min(1).max(1000),
    unitPrice: moneySchema,
    // Defaults to today's business date.
    serviceDate: calendarDateSchema.optional(),
});

export const paymentMethodSchema = z.enum([
    "CASH",
    "BKASH",
    "NAGAD",
    "ROCKET",
    "CARD",
    "BANK_TRANSFER",
]);

export const createPaymentSchema = z
    .object({
        type: z.enum(["PAYMENT", "REFUND"]).default("PAYMENT"),
        // CITY_LEDGER moves the balance to a company account instead.
        method: z.union([paymentMethodSchema, z.literal("CITY_LEDGER")]),
        companyId: z.string().min(1).optional(),
        amount: positiveMoneySchema,
        reference: z.string().trim().max(100).optional(),
        note: z.string().trim().max(500).optional(),
    })
    .refine((v) => (v.method === "CITY_LEDGER") === Boolean(v.companyId), {
        message: "Pick the company to charge",
        path: ["companyId"],
    })
    .refine((v) => v.method !== "CITY_LEDGER" || v.type === "PAYMENT", {
        message: "A refund can't go to a company account",
        path: ["method"],
    });

export const voidSchema = z.object({
    reason: z.string().trim().min(1, "Enter a reason").max(500),
});

export type CreateChargeInput = z.infer<typeof createChargeSchema>;
export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;

export const discountSchema = z.object({
    kind: z.enum(["PERCENT", "AMOUNT"]),
    // Percent: 0–100 with ≤ 2 decimals. Amount: taka.
    value: moneySchema.refine((v) => Number(v) > 0, "Must be more than 0"),
    reason: z.string().trim().min(1, "Enter a reason").max(200),
});

export const emailInvoiceSchema = z.object({
    // Defaults to the guest's email on the invoice.
    to: z.preprocess(
        (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
        z.string().trim().email("Enter a valid email").optional(),
    ),
});

export const paymentIdParamSchema = z.object({ id: z.string().min(1) });

export type DiscountInput = z.infer<typeof discountSchema>;
