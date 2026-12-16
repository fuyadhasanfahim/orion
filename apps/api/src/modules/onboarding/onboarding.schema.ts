import { z } from "zod";
import { basePriceSchema } from "../room-types/room-type.schema.js";
import { createRoomSchema } from "../rooms/room.schema.js";

export const createHotelSchema = z.object({
    name: z.string().trim().min(2, "Enter the hotel name").max(120),
    city: z.string().trim().min(1, "Select a city").max(80),
    address: z.string().trim().min(4, "Enter the address").max(300),
    phone: z
        .string()
        .trim()
        .regex(/^(?:\+?88)?01[3-9]\d{8}$/, "Enter a Bangladeshi mobile number like 01712345678"),
});

const roomType = z.object({
    name: z.string().trim().min(1, "Name the room type").max(80),
    capacity: z.number().int().min(1).max(20),
    basePrice: basePriceSchema,
});

const room = createRoomSchema.pick({ roomNumber: true, floor: true });

const legacyRoomType = roomType.extend({
    roomCount: z.number().int().min(1).max(200),
    firstRoomNumber: z.number().int().min(1).max(99_999),
});

export const quickRoomsSchema = z.object({
    roomTypes: z
        .array(z.union([roomType.extend({ rooms: z.array(room).min(1).max(200) }), legacyRoomType]))
        .min(1, "Add at least one room type")
        .max(10),
});

export type CreateHotelInput = z.infer<typeof createHotelSchema>;
export type QuickRoomsInput = z.infer<typeof quickRoomsSchema>;
