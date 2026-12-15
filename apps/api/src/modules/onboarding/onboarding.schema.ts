import { z } from "zod";
import { basePriceSchema } from "../room-types/room-type.schema.js";

export const createHotelSchema = z.object({
    name: z.string().trim().min(2, "Enter the hotel name").max(120),
    city: z.string().trim().min(1, "Select a city").max(80),
    address: z.string().trim().min(4, "Enter the address").max(300),
    phone: z
        .string()
        .trim()
        .regex(/^(?:\+?88)?01[3-9]\d{8}$/, "Enter a Bangladeshi mobile number like 01712345678"),
});

// Quick room setup: per room type, how many rooms and the first number —
// "101" × 5 gives 101–105.
export const quickRoomsSchema = z.object({
    roomTypes: z
        .array(
            z.object({
                name: z.string().trim().min(1, "Name the room type").max(80),
                capacity: z.number().int().min(1).max(20),
                basePrice: basePriceSchema,
                roomCount: z.number().int().min(1, "At least one room").max(200),
                firstRoomNumber: z.number().int().min(1).max(99_999),
            }),
        )
        .min(1, "Add at least one room type")
        .max(10),
});

export type CreateHotelInput = z.infer<typeof createHotelSchema>;
export type QuickRoomsInput = z.infer<typeof quickRoomsSchema>;
