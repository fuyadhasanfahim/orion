import { z } from "zod";
import { calendarDateSchema } from "../reservations/reservation.schema.js";

export const leaveRequestInput = z
    .object({
        employeeId: z.string().min(1).max(128).optional(),
        type: z.enum(["SICK", "REGULAR", "PAID"]),
        startDate: calendarDateSchema,
        endDate: calendarDateSchema,
        subject: z.string().trim().min(1).max(120),
        description: z.string().trim().min(1).max(2000),
    })
    .refine(({ startDate, endDate }) => endDate >= startDate, {
        path: ["endDate"],
        message: "The end date must be on or after the start date.",
    });

export const leaveDecisionInput = z.object({ status: z.enum(["APPROVED", "REJECTED"]) });

export type LeaveRequestInput = z.infer<typeof leaveRequestInput>;
export type LeaveDecision = z.infer<typeof leaveDecisionInput>["status"];
