import { listWindow, type ListPage } from "../../core/pagination.js";
import { Prisma } from "../../generated/prisma/client.js";
import type { TaskStatus } from "../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../core/errors.js";
import { calendarDate, todayBusinessDate } from "../../lib/business-date.js";
import { formatCalendarDate } from "../reservations/reservation.service.js";
import type { CreateTaskInput, TaskStep, UpdateTaskInput } from "./task.schema.js";

export interface TaskActor {
    userId: string;
    // Holds tasks.manage: may assign, edit, cancel and reopen any task.
    canManage: boolean;
}

const INCLUDE = {
    room: { select: { id: true, roomNumber: true } },
    assignee: { select: { id: true, name: true } },
    createdBy: { select: { id: true, name: true } },
} satisfies Prisma.TaskInclude;

type TaskRow = Prisma.TaskGetPayload<{ include: typeof INCLUDE }>;

export interface TaskItem {
    id: string;
    kind: TaskRow["kind"];
    title: string;
    description: string | null;
    priority: TaskRow["priority"];
    status: TaskStatus;
    room: { id: string; roomNumber: string } | null;
    assignee: { id: string; name: string } | null;
    createdBy: { id: string; name: string } | null;
    dueDate: string | null;
    overdue: boolean;
    roomOutOfService: boolean;
    completedAt: string | null;
    resolution: string | null;
    createdAt: string;
}

const OPEN: TaskStatus[] = ["OPEN", "IN_PROGRESS"];

function toItem(t: TaskRow): TaskItem {
    const dueDate = t.dueDate ? formatCalendarDate(t.dueDate) : null;
    return {
        id: t.id,
        kind: t.kind,
        title: t.title,
        description: t.description,
        priority: t.priority,
        status: t.status,
        room: t.room,
        assignee: t.assignee,
        createdBy: t.createdBy,
        dueDate,
        overdue: dueDate !== null && OPEN.includes(t.status) && dueDate < todayBusinessDate(),
        roomOutOfService: t.roomOutOfService,
        completedAt: t.completedAt?.toISOString() ?? null,
        resolution: t.resolution,
        createdAt: t.createdAt.toISOString(),
    };
}

export async function listTasks(
    organizationId: string,
    userId: string,
    query: { status: "open" | "closed" | "all"; mine: boolean },
): Promise<TaskItem[]> {
    return (await listTasksPage(organizationId, userId, query)).rows;
}

export async function listTasksPage(organizationId: string, userId: string, query: { status: "open" | "closed" | "all"; mine: boolean }, page?: ListPage) {
    const where = {
            organizationId,
            ...(query.status === "open" ? { status: { in: OPEN } } : {}),
            ...(query.status === "closed" ? { status: { notIn: OPEN } } : {}),
            ...(query.mine ? { assigneeId: userId } : {}),
        };
    const { rows, pagination } = await listWindow(page, 500, (window) =>
        prisma.task.findMany({
            where,
            include: INCLUDE,
            // Postgres orders enums by declaration: URGENT is the "largest".
            orderBy: [{ priority: "desc" }, { createdAt: "asc" }, { id: "asc" }],
            ...window,
        }), () => prisma.task.count({ where }));
    const items = rows.map(toItem);
    return { rows: items, pagination };
}

/** Staff who can be given a task. */
export async function listAssignees(organizationId: string) {
    const members = await prisma.organizationMembership.findMany({
        where: { organizationId },
        select: { role: true, user: { select: { id: true, name: true } } },
        orderBy: { user: { name: "asc" } },
    });
    return members.map((m) => ({ id: m.user.id, name: m.user.name, role: m.role }));
}

async function assertRoom(
    db: Prisma.TransactionClient,
    organizationId: string,
    roomId: string | null | undefined,
) {
    if (!roomId) return;
    const room = await db.room.findFirst({
        where: { id: roomId, organizationId },
        select: { id: true },
    });
    if (!room) throw new AppError(404, "Room not found");
}

async function assertAssignee(
    organizationId: string,
    actor: TaskActor,
    assigneeId: string | null | undefined,
) {
    if (!assigneeId) return;
    if (!actor.canManage && assigneeId !== actor.userId) {
        throw new AppError(403, "Only a manager can assign tasks to someone else");
    }
    const member = await prisma.organizationMembership.findFirst({
        where: { organizationId, userId: assigneeId },
        select: { id: true },
    });
    if (!member) throw new AppError(404, "That person isn't on this hotel's staff");
}

export async function createTask(
    organizationId: string,
    actor: TaskActor,
    input: CreateTaskInput,
): Promise<TaskItem> {
    await assertAssignee(organizationId, actor, input.assigneeId);
    if (input.takeRoomOutOfService && (input.kind !== "REPAIR" || !input.roomId)) {
        throw new AppError(422, "Only a repair for a specific room can take it out of service");
    }

    return prisma.$transaction(async (tx) => {
        await assertRoom(tx, organizationId, input.roomId);
        let roomOutOfService = false;
        if (input.takeRoomOutOfService && input.roomId) {
            // Same lock and occupant rule as a manual status change.
            await tx.$queryRaw`SELECT id FROM room WHERE id = ${input.roomId} FOR UPDATE`;
            const room = await tx.room.findUniqueOrThrow({ where: { id: input.roomId } });
            if (room.status !== "OUT_OF_SERVICE") {
                const occupant = await tx.reservation.findFirst({
                    where: { roomId: room.id, status: "CHECKED_IN" },
                    select: { guestName: true },
                });
                if (occupant) {
                    throw new AppError(
                        409,
                        `Room ${room.roomNumber} is occupied by ${occupant.guestName} — move or check them out before taking it out of service.`,
                    );
                }
                await tx.room.update({
                    where: { id: room.id },
                    data: { status: "OUT_OF_SERVICE" },
                });
                roomOutOfService = true;
            }
        }
        const task = await tx.task.create({
            data: {
                organizationId,
                kind: input.kind,
                title: input.title,
                description: input.description || null,
                priority: input.priority,
                roomId: input.roomId,
                assigneeId: input.assigneeId,
                createdById: actor.userId,
                dueDate: input.dueDate ? calendarDate(input.dueDate) : null,
                roomOutOfService,
            },
            include: INCLUDE,
        });
        return toItem(task);
    });
}

async function findTask(db: Prisma.TransactionClient, organizationId: string, id: string) {
    const task = await db.task.findFirst({ where: { id, organizationId } });
    if (!task) throw new AppError(404, "Task not found");
    return task;
}

export async function updateTask(
    organizationId: string,
    actor: TaskActor,
    id: string,
    input: UpdateTaskInput,
): Promise<TaskItem> {
    const task = await findTask(prisma, organizationId, id);
    if (!OPEN.includes(task.status)) throw new AppError(409, "Reopen the task to edit it.");
    await assertAssignee(organizationId, actor, input.assigneeId);
    await assertRoom(prisma, organizationId, input.roomId);
    if (task.roomOutOfService && input.roomId !== undefined && input.roomId !== task.roomId) {
        throw new AppError(
            409,
            "This task took its room out of service — close it instead of moving it.",
        );
    }
    const { dueDate, ...rest } = input;
    const updated = await prisma.task.update({
        where: { id },
        data: {
            ...rest,
            ...(dueDate !== undefined ? { dueDate: dueDate ? calendarDate(dueDate) : null } : {}),
        },
        include: INCLUDE,
    });
    return toItem(updated);
}

const STEPS: Record<TaskStep, { from: TaskStatus[]; to: TaskStatus; managerOnly: boolean }> = {
    start: { from: ["OPEN"], to: "IN_PROGRESS", managerOnly: false },
    complete: { from: ["OPEN", "IN_PROGRESS"], to: "DONE", managerOnly: false },
    cancel: { from: ["OPEN", "IN_PROGRESS"], to: "CANCELLED", managerOnly: true },
    reopen: { from: ["DONE", "CANCELLED"], to: "OPEN", managerOnly: true },
};

/**
 * Moves a task along. The assignee may start and complete their own task;
 * everything else needs tasks.manage. Closing a repair that took its room
 * out of service hands the room back to housekeeping as DIRTY.
 */
export async function stepTask(
    organizationId: string,
    actor: TaskActor,
    id: string,
    step: TaskStep,
    resolution?: string,
): Promise<{ task: TaskItem; roomReleased: string | null }> {
    const rule = STEPS[step];
    return prisma.$transaction(async (tx) => {
        const task = await findTask(tx, organizationId, id);
        const own = task.assigneeId === actor.userId;
        if (!actor.canManage && (rule.managerOnly || !own)) {
            throw new AppError(403, "You can only update tasks assigned to you");
        }
        if (!rule.from.includes(task.status)) {
            throw new AppError(
                409,
                `A ${task.status.toLowerCase().replace("_", " ")} task can't be moved that way.`,
            );
        }

        let roomReleased: string | null = null;
        const closing = rule.to === "DONE" || rule.to === "CANCELLED";
        if (closing && task.roomOutOfService && task.roomId) {
            await tx.$queryRaw`SELECT id FROM room WHERE id = ${task.roomId} FOR UPDATE`;
            const released = await tx.room.updateMany({
                where: { id: task.roomId, status: "OUT_OF_SERVICE" },
                data: { status: "DIRTY" },
            });
            if (released.count > 0) {
                roomReleased = (await tx.room.findUniqueOrThrow({ where: { id: task.roomId } }))
                    .roomNumber;
            }
        }

        const updated = await tx.task.update({
            where: { id },
            data: {
                status: rule.to,
                ...(closing
                    ? {
                          completedAt: new Date(),
                          resolution: resolution || null,
                          roomOutOfService: false,
                      }
                    : {}),
                ...(step === "reopen" ? { completedAt: null, resolution: null } : {}),
            },
            include: INCLUDE,
        });
        return { task: toItem(updated), roomReleased };
    });
}

/** Open tasks assigned to this user — for the notification bell. */
export async function countMyOpenTasks(organizationId: string, userId: string): Promise<number> {
    return prisma.task.count({
        where: { organizationId, assigneeId: userId, status: { in: OPEN } },
    });
}
