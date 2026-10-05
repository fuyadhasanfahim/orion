import { z } from "zod";

const MAX_NAME_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 1000;
const MAX_CAPACITY = 50;
const MAX_BASE_PRICE = 1_000_000;

// Decimal amounts travel as strings (see PostgreSQL Decimal column) so
// nothing gets silently rounded through a JS number.
export const basePriceSchema = z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, "Enter a non-negative amount with up to 2 decimal places")
    .refine(
        (value) => Number(value) <= MAX_BASE_PRICE,
        `Base price must be at most ${MAX_BASE_PRICE}`,
    );

export const createRoomTypeSchema = z.object({
    name: z.string().trim().min(1, "Enter a room type name").max(MAX_NAME_LENGTH),
    description: z.string().trim().max(MAX_DESCRIPTION_LENGTH).optional(),
    capacity: z.number().int().positive().max(MAX_CAPACITY),
    basePrice: basePriceSchema,
});

export const updateRoomTypeSchema = createRoomTypeSchema.partial();

export const roomTypeIdParamSchema = z.object({
    id: z.string().min(1, "Missing room type id"),
});

export type CreateRoomTypeInput = z.infer<typeof createRoomTypeSchema>;
export type UpdateRoomTypeInput = z.infer<typeof updateRoomTypeSchema>;
