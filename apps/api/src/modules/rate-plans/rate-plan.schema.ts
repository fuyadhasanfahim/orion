import { z } from "zod";
import { calendarDateSchema } from "../reservations/reservation.schema.js";

// Signed: a percentage can lower the price ("-15") as well as raise it.
const valueSchema = z
    .union([z.string().trim(), z.number()])
    .transform(String)
    .pipe(z.string().regex(/^-?\d{1,7}(\.\d{1,2})?$/, "Enter a number with at most 2 decimals"));

// No defaults here: `.partial()` for edits must leave omitted fields alone
// (Zod 4 would still apply a `.default()` inside a partial).
const ratePlanFields = z.object({
    name: z.string().trim().min(1, "Enter a name").max(100),
    kind: z.enum(["SEASONAL", "WEEKEND", "CORPORATE"]),
    roomTypeId: z.string().min(1).nullable(),
    startDate: calendarDateSchema.nullable(),
    endDate: calendarDateSchema.nullable(),
    weekdays: z.array(z.number().int().min(0).max(6)).max(7),
    adjustment: z.enum(["PERCENT", "FIXED"]),
    value: valueSchema,
    active: z.boolean(),
});

type Fields = z.infer<typeof ratePlanFields>;

function checkPlan(plan: Partial<Fields>, ctx: z.RefinementCtx): void {
    if (plan.startDate && plan.endDate && plan.endDate < plan.startDate) {
        ctx.addIssue({
            code: "custom",
            message: "End date is before the start date",
            path: ["endDate"],
        });
    }
    if (plan.adjustment === "PERCENT" && plan.value !== undefined) {
        const v = Number(plan.value);
        if (v < -100 || v > 500) {
            ctx.addIssue({
                code: "custom",
                message: "Use a percentage between -100 and 500",
                path: ["value"],
            });
        }
    }
    if (plan.adjustment === "FIXED" && plan.value !== undefined && Number(plan.value) < 0) {
        ctx.addIssue({ code: "custom", message: "A price can't be negative", path: ["value"] });
    }
    if (plan.kind === "SEASONAL" && plan.startDate === null && plan.endDate === null) {
        ctx.addIssue({ code: "custom", message: "A season needs dates", path: ["startDate"] });
    }
    if (plan.kind === "WEEKEND" && plan.weekdays?.length === 0) {
        ctx.addIssue({
            code: "custom",
            message: "Pick the nights it applies to",
            path: ["weekdays"],
        });
    }
}

export const createRatePlanSchema = ratePlanFields
    .extend({
        roomTypeId: ratePlanFields.shape.roomTypeId.default(null),
        startDate: ratePlanFields.shape.startDate.default(null),
        endDate: ratePlanFields.shape.endDate.default(null),
        weekdays: ratePlanFields.shape.weekdays.default([]),
        active: ratePlanFields.shape.active.default(true),
    })
    .superRefine(checkPlan);

// A partial edit is checked again in the service against the merged plan.
export const updateRatePlanSchema = ratePlanFields.partial();

export const ratePlanIdParamSchema = z.object({ id: z.string().min(1) });

export const quoteQuerySchema = z
    .object({
        roomId: z.string().min(1),
        checkInDate: calendarDateSchema,
        checkOutDate: calendarDateSchema,
        ratePlanId: z.string().min(1).optional(),
    })
    .refine((q) => q.checkOutDate > q.checkInDate, {
        message: "Check-out date must be after check-in date",
        path: ["checkOutDate"],
    });

export type CreateRatePlanInput = z.infer<typeof createRatePlanSchema>;
export type UpdateRatePlanInput = z.infer<typeof updateRatePlanSchema>;
export { checkPlan };
