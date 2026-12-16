import { z } from "zod";
import { calendarDateSchema } from "../reservations/reservation.schema.js";

export const expenseInputSchema = z.object({
    requestId: z.uuid(),
    paidOn: calendarDateSchema,
    category: z.enum(["SUPPLIES", "UTILITIES", "MAINTENANCE", "RENT", "OTHER"]),
    amount: z.string().trim().regex(/^\d{1,10}(\.\d{1,2})?$/, "Enter an amount with up to two decimal places.")
        .refine((amount) => Number(amount) > 0, "Enter an amount greater than zero."),
    description: z.string().trim().min(1, "Enter a description.").max(160),
    reference: z.string().trim().max(120).optional().transform((value) => value || null),
});

export type ExpenseInput = z.infer<typeof expenseInputSchema>;
