import { z } from "zod";

const CALENDAR_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

// Rejects both malformed strings and JS Date's "rollover" behavior (e.g.
// "2026-02-30" silently becoming March 2nd) — round-tripping through
// toISOString() and comparing catches that.
function isValidCalendarDate(value: string): boolean {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const calendarDateSchema = z
    .string()
    .regex(CALENDAR_DATE_REGEX, "Use YYYY-MM-DD")
    .refine(isValidCalendarDate, "Enter a valid date");

const baseReservationFields = z.object({
    roomId: z.string().trim().min(1, "Select a room"),
    guestName: z.string().trim().min(1, "Enter the guest's name").max(200),
    guestEmail: z.string().trim().min(1, "Enter the guest's email").email("Enter a valid email"),
    guestPhone: z.string().trim().min(1, "Enter the guest's phone number").max(30),
    checkInDate: calendarDateSchema,
    checkOutDate: calendarDateSchema,
    notes: z.string().trim().max(2000).optional(),
});

export const createReservationSchema = baseReservationFields.refine(
    (v) => v.checkOutDate > v.checkInDate,
    { message: "Check-out date must be after check-in date", path: ["checkOutDate"] },
);

export const updateReservationSchema = baseReservationFields.partial();

export const reservationIdParamSchema = z.object({
    id: z.string().min(1, "Missing reservation id"),
});

export type CreateReservationInput = z.infer<typeof createReservationSchema>;
export type UpdateReservationInput = z.infer<typeof updateReservationSchema>;
