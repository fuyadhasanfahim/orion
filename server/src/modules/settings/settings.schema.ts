import { z } from "zod";

const percentSchema = z
    .union([z.string().trim(), z.number()])
    .transform(String)
    .pipe(
        z
            .string()
            .regex(/^\d{1,3}(\.\d{1,2})?$/, "Use a percentage with at most 2 decimals")
            .refine((v) => Number(v) <= 100, "Must be between 0 and 100"),
    );

const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM (24-hour)");

// Blank optional text means "clear it".
const optionalText = (max: number) =>
    z.preprocess(
        (v) => (typeof v === "string" && v.trim() === "" ? null : v),
        z.string().trim().max(max).nullable().optional(),
    );

export const updateHotelSettingsSchema = z.object({
    name: z.string().trim().min(1, "Enter the hotel name").max(200).optional(),
    city: z.string().trim().min(1, "Enter the city").max(100).optional(),
    address: z.string().trim().min(1, "Enter the address").max(500).optional(),
    phone: optionalText(30),
    email: z.preprocess(
        (v) => (typeof v === "string" && v.trim() === "" ? null : v),
        z.string().trim().email("Enter a valid email").nullable().optional(),
    ),
    vatRegistrationNo: optionalText(50),
    vatRate: percentSchema.optional(),
    serviceChargeRate: percentSchema.optional(),
    checkInTime: timeSchema.optional(),
    checkOutTime: timeSchema.optional(),
    notifyGuestEmail: z.boolean().optional(),
    notifyGuestSms: z.boolean().optional(),
    // Fraud controls — owner only (enforced in the route).
    maxDiscountPercent: percentSchema.optional(),
    cashVarianceThreshold: z
        .union([z.string().trim(), z.number()])
        .transform(String)
        .pipe(z.string().regex(/^\d{1,8}(\.\d{1,2})?$/, "Enter an amount with at most 2 decimals"))
        .optional(),
});

export const OWNER_ONLY_SETTINGS = ["maxDiscountPercent", "cashVarianceThreshold"] as const;

export type UpdateHotelSettingsInput = z.infer<typeof updateHotelSettingsSchema>;
