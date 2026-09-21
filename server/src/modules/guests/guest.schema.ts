import { z } from "zod";

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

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
