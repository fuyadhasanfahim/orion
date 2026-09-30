import { z } from "zod";
import { calendarDateSchema } from "../reservations/reservation.schema.js";

const MAX_ROOM_NUMBER_LENGTH = 20;

export const createRoomSchema = z.object({
    roomTypeId: z.string().trim().min(1, "Select a room type"),
    // String, not numeric — not every hotel numbers rooms purely numerically
    // (e.g. "101A", "PH-1").
    roomNumber: z.string().trim().min(1, "Enter a room number").max(MAX_ROOM_NUMBER_LENGTH),
    floor: z.number().int().min(-5).max(200),
});

// Deliberately excludes `status` — it never reaches the service layer
// through the generic create/update schema, unknown keys (e.g. a client
// sending status here) are silently stripped by Zod. The only way to change
// status is the dedicated updateRoomStatusSchema below.
export const updateRoomSchema = createRoomSchema.partial();

export const roomIdParamSchema = z.object({
    id: z.string().min(1, "Missing room id"),
});

export const roomStatusSchema = z.enum([
    "CLEAN",
    "DIRTY",
    "CLEANING",
    "INSPECTED",
    "OUT_OF_SERVICE",
]);

export const updateRoomStatusSchema = z.object({
    status: roomStatusSchema,
});

export const createRoomBlockSchema = z
    .object({
        startDate: calendarDateSchema,
        // Exclusive — the first day the room is bookable again.
        endDate: calendarDateSchema,
        reason: z.string().trim().min(1, "Enter a reason").max(200),
    })
    .refine((v) => v.endDate > v.startDate, {
        message: "End date must be after start date",
        path: ["endDate"],
    });

export const roomBlockParamSchema = z.object({
    id: z.string().min(1, "Missing room id"),
    blockId: z.string().min(1, "Missing block id"),
});

export type CreateRoomBlockInput = z.infer<typeof createRoomBlockSchema>;
export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type UpdateRoomInput = z.infer<typeof updateRoomSchema>;
export type UpdateRoomStatusInput = z.infer<typeof updateRoomStatusSchema>;
