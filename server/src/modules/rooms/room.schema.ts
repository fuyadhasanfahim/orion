import { z } from "zod";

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

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type UpdateRoomInput = z.infer<typeof updateRoomSchema>;
export type UpdateRoomStatusInput = z.infer<typeof updateRoomStatusSchema>;
