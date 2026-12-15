import { z } from "zod";

// ALL is a distinct value, not the absence of a filter — the service
// defaults to the "needs attention" subset when `status` is omitted
// entirely, so a client must say ALL explicitly to see every room.
export const housekeepingStatusFilterSchema = z.enum([
    "ALL",
    "CLEAN",
    "DIRTY",
    "CLEANING",
    "INSPECTED",
    "OUT_OF_SERVICE",
]);

export const listHousekeepingRoomsQuerySchema = z.object({
    status: housekeepingStatusFilterSchema.optional(),
});

export type HousekeepingStatusFilter = z.infer<typeof housekeepingStatusFilterSchema>;
