import { z } from "zod";
import { normalizeBangladeshPhone } from "../../lib/phone.js";

const CALENDAR_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

// Rejects both malformed strings and JS Date's "rollover" behavior (e.g.
// "2026-02-30" silently becoming March 2nd) — round-tripping through
// toISOString() and comparing catches that.
function isValidCalendarDate(value: string): boolean {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export const calendarDateSchema = z
    .string()
    .regex(CALENDAR_DATE_REGEX, "Use YYYY-MM-DD")
    .refine(isValidCalendarDate, "Enter a valid date");

// The guest's phone is the primary identifier (see lib/phone.ts) — this
// normalizes it once at the API boundary so every downstream consumer
// (service, Guest lookup) always works with the same canonical form.
const guestPhoneSchema = z
    .string()
    .trim()
    .min(1, "Enter the guest's phone number")
    .transform((value, ctx) => {
        const normalized = normalizeBangladeshPhone(value);
        if (!normalized) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: "Enter a valid Bangladesh phone number",
            });
            return z.NEVER;
        }
        return normalized;
    });

// Optional: blank input means "no email", not a validation error.
const guestEmailSchema = z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
    z.string().trim().email("Enter a valid email").optional(),
);

const baseReservationFields = z.object({
    roomId: z.string().trim().min(1, "Select a room"),
    guestName: z.string().trim().min(1, "Enter the guest's name").max(200),
    guestEmail: guestEmailSchema,
    guestPhone: guestPhoneSchema,
    checkInDate: calendarDateSchema,
    checkOutDate: calendarDateSchema,
    notes: z.string().trim().max(2000).optional(),
    // A corporate (or other) rate plan for this booking; null clears it.
    ratePlanId: z.string().min(1).nullable().optional(),
});

export const createReservationSchema = baseReservationFields.refine(
    (v) => v.checkOutDate > v.checkInDate,
    { message: "Check-out date must be after check-in date", path: ["checkOutDate"] },
);

export const updateReservationSchema = baseReservationFields.partial();

// Several rooms, one guest (the group's contact) and one set of dates.
export const createGroupReservationSchema = baseReservationFields
    .omit({ roomId: true })
    .extend({
        name: z.string().trim().min(1, "Enter a group name").max(200),
        roomIds: z.array(z.string().trim().min(1)).min(2, "Pick at least two rooms").max(50),
    })
    .refine((v) => v.checkOutDate > v.checkInDate, {
        message: "Check-out date must be after check-in date",
        path: ["checkOutDate"],
    });

export const groupActionParamSchema = z.object({
    groupId: z.string().min(1),
    action: z.enum(["confirm", "cancel"]),
});

export type CreateGroupReservationInput = z.infer<typeof createGroupReservationSchema>;

export const reservationIdParamSchema = z.object({
    id: z.string().min(1, "Missing reservation id"),
});

// Deliberately not the strict guestPhoneSchema: this backs a live "does this
// guest already exist" lookup while the user is still typing, so an
// unrecognizable phone should resolve to "no match" rather than a 422.
export const guestLookupQuerySchema = z.object({
    phone: z.string().trim().min(1, "Missing phone"),
});

export type CreateReservationInput = z.infer<typeof createReservationSchema>;
export type UpdateReservationInput = z.infer<typeof updateReservationSchema>;

export const checkOutSchema = z.object({
    // Early departure: bill only the nights actually stayed.
    shortenStay: z.boolean().optional(),
});

export const moveRoomSchema = z.object({
    roomId: z.string().trim().min(1, "Select a room"),
});

// The availability calendar: up to two months from `from`.
export const calendarQuerySchema = z.object({
    from: calendarDateSchema,
    days: z.coerce.number().int().min(1).max(62).default(14),
});
