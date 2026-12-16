import { z } from "zod";
import { normalizeBangladeshPhone } from "../../lib/phone.js";
import { calendarDateSchema } from "../reservations/reservation.schema.js";

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 200;

export const guestListQuerySchema = z.object({
    search: z.string().trim().max(200).optional(),
    page: z.coerce.number().int().min(1).optional().default(1),
    pageSize: z.coerce
        .number()
        .int()
        .min(1)
        .max(MAX_PAGE_SIZE)
        .optional()
        .default(DEFAULT_PAGE_SIZE),
});

export const guestIdParamSchema = z.object({
    id: z.string().min(1, "Missing guest id"),
});

export type GuestListQuery = z.infer<typeof guestListQuerySchema>;

// Blank text means "clear it".
const optionalText = (max: number) =>
    z.preprocess(
        (v) => (typeof v === "string" && v.trim() === "" ? null : v),
        z.string().trim().max(max).nullable().optional(),
    );

export const guestIdTypeSchema = z.enum([
    "NID",
    "PASSPORT",
    "DRIVING_LICENSE",
    "BIRTH_CERTIFICATE",
    "OTHER",
]);

export const updateGuestSchema = z
    .object({
        name: z.string().trim().min(1, "Enter the guest's name").max(200).optional(),
        phone: z
            .string()
            .trim()
            .transform((value, ctx) => {
                const normalized = normalizeBangladeshPhone(value);
                if (!normalized) {
                    ctx.addIssue({
                        code: "custom",
                        message: "Enter a valid Bangladesh phone number",
                    });
                    return z.NEVER;
                }
                return normalized;
            })
            .optional(),
        email: z.preprocess(
            (v) => (typeof v === "string" && v.trim() === "" ? null : v),
            z.string().trim().email("Enter a valid email").nullable().optional(),
        ),
        nationality: optionalText(80),
        idType: guestIdTypeSchema.nullable().optional(),
        idNumber: optionalText(50),
        dateOfBirth: z.preprocess(
            (v) => (v === "" ? null : v),
            calendarDateSchema.nullable().optional(),
        ),
        address: optionalText(500),
        notes: optionalText(2000),
    })
    // Type and number travel together (also a DB CHECK).
    .refine(
        (v) =>
            v.idType === undefined ||
            v.idNumber === undefined ||
            (v.idType === null) === (v.idNumber === null),
        {
            message: "Choose an ID type and enter its number, or clear both",
            path: ["idNumber"],
        },
    );

export const mergeGuestSchema = z.object({
    duplicateId: z.string().min(1, "Choose the duplicate profile"),
});

export type UpdateGuestInput = z.infer<typeof updateGuestSchema>;
