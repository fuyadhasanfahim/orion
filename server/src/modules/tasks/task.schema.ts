import { z } from "zod";
import { calendarDateSchema } from "../reservations/reservation.schema.js";

const kind = z.enum(["REPAIR", "CLEANING", "OTHER"]);
const priority = z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]);

export const createTaskSchema = z.object({
    kind,
    title: z.string().trim().min(1, "Describe the task").max(200),
    description: z.string().trim().max(2000).optional(),
    priority: priority.default("NORMAL"),
    roomId: z.string().min(1).nullable().default(null),
    // Assigning someone needs tasks.manage — checked in the service.
    assigneeId: z.string().min(1).nullable().default(null),
    dueDate: calendarDateSchema.nullable().default(null),
    // Repairs only: take the room out of service until the task is closed.
    takeRoomOutOfService: z.boolean().default(false),
});

export const updateTaskSchema = z.object({
    kind: kind.optional(),
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    priority: priority.optional(),
    roomId: z.string().min(1).nullable().optional(),
    assigneeId: z.string().min(1).nullable().optional(),
    dueDate: calendarDateSchema.nullable().optional(),
});

export const taskListQuerySchema = z.object({
    status: z.enum(["open", "closed", "all"]).default("open"),
    mine: z
        .enum(["true", "false"])
        .default("false")
        .transform((v) => v === "true"),
});

export const taskIdParamSchema = z.object({ id: z.string().min(1) });

export const taskStepSchema = z.object({
    step: z.enum(["start", "complete", "cancel", "reopen"]),
});

export const taskStepBodySchema = z.object({
    resolution: z.string().trim().max(1000).optional(),
});

export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type TaskStep = z.infer<typeof taskStepSchema>["step"];
