import { z } from "zod";
import { calendarDateSchema } from "../reservations/reservation.schema.js";

const MAX_RANGE_DAYS = 366;

// `to` is inclusive: from=2026-10-01&to=2026-10-31 is all of October.
export const reportRangeSchema = z
    .object({ from: calendarDateSchema, to: calendarDateSchema })
    .refine((r) => r.to >= r.from, {
        message: "End date must be on or after start date",
        path: ["to"],
    })
    .refine(
        (r) =>
            (Date.parse(`${r.to}T00:00:00Z`) - Date.parse(`${r.from}T00:00:00Z`)) / 86_400_000 <
            MAX_RANGE_DAYS,
        { message: "Pick a range of at most one year", path: ["to"] },
    );

export const activityQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(200).default(25),
    category: z.enum(["reservation", "room", "billing", "team", "settings"]).optional(),
    actorId: z.string().min(1).optional(),
    search: z.string().trim().max(200).optional(),
});

export type ReportRange = z.infer<typeof reportRangeSchema>;
export type ActivityQuery = z.infer<typeof activityQuerySchema>;
