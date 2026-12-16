import { z } from "zod";
import { Prisma } from "../../generated/prisma/client.js";

export const payrollMonthSchema = z.string().regex(/^[1-9]\d{3}-(0[1-9]|1[0-2])$/, "Select a valid pay month.");

export const payrollMoneySchema = z.string().trim()
    .regex(/^\d{1,10}(\.\d{1,2})?$/, "Enter a non-negative amount with up to two decimal places.");

export const payrollAmountsSchema = z.object({
    baseSalary: payrollMoneySchema,
    allowances: payrollMoneySchema,
    deductions: payrollMoneySchema,
}).transform((input, ctx) => {
    const baseSalary = new Prisma.Decimal(input.baseSalary);
    const allowances = new Prisma.Decimal(input.allowances);
    const deductions = new Prisma.Decimal(input.deductions);
    if (deductions.gt(baseSalary.plus(allowances))) {
        ctx.addIssue({ code: "custom", path: ["deductions"], message: "Deductions cannot exceed salary plus allowances." });
        return z.NEVER;
    }
    return { baseSalary, allowances, deductions };
});

export type PayrollAmounts = z.infer<typeof payrollAmountsSchema>;

const revision = z.number().int().min(1).max(2_147_483_647);

export const payrollDraftSchema = z.object({ revision: revision.optional() });

export const payrollTransitionSchema = z.discriminatedUnion("action", [
    z.object({ action: z.literal("review"), revision }),
    z.object({ action: z.literal("reopen"), revision }),
    z.object({ action: z.literal("approve"), revision }),
    z.object({
        action: z.literal("pay"),
        revision,
        paymentReference: z.string().trim().min(1, "Enter a payment reference.").max(120),
    }),
]);

export type PayrollTransition = z.infer<typeof payrollTransitionSchema>;
