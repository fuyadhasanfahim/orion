import { Router, type NextFunction, type Request, type Response } from "express";
import { requireSession } from "../../middlewares/require-session.js";
import {
    hasPermission,
    requireTasksManage,
    requireTenantContext,
    type TenantScopedRequest,
} from "../../middlewares/require-tenant-context.js";
import { logActivity } from "../../lib/activity.js";
import {
    createTaskSchema,
    taskIdParamSchema,
    taskListQuerySchema,
    taskStepBodySchema,
    taskStepSchema,
    updateTaskSchema,
} from "./task.schema.js";
import {
    createTask,
    listAssignees,
    listTasks,
    stepTask,
    updateTask,
    type TaskActor,
} from "./task.service.js";

function actorOf(req: Request): TaskActor {
    const { tenant, session } = req as TenantScopedRequest;
    return { userId: session.userId, canManage: hasPermission(tenant.access, "tasks.manage") };
}

function handle(status: number, run: (organizationId: string, req: Request) => Promise<unknown>) {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            res.status(status).json(
                await run((req as TenantScopedRequest).tenant.organizationId, req),
            );
        } catch (err) {
            next(err);
        }
    };
}

const STEP_VERB = {
    start: "Started",
    complete: "Completed",
    cancel: "Cancelled",
    reopen: "Reopened",
};

// Anyone in the hotel may report a task or move their own along; Super Admin
// platform view is read-only (requireTasksManage answers it with that 403).
function notPlatformView(req: Request, res: Response, next: NextFunction): void {
    if ((req as TenantScopedRequest).tenant.access.mode === "PLATFORM_VIEW") {
        requireTasksManage(req, res, next);
        return;
    }
    next();
}

export const taskRoutes: Router = Router();

taskRoutes.use(requireSession, requireTenantContext);

taskRoutes.get(
    "/",
    handle(200, async (org, req) => ({
        tasks: await listTasks(org, actorOf(req).userId, taskListQuerySchema.parse(req.query)),
    })),
);
taskRoutes.get(
    "/assignees",
    handle(200, async (org) => ({ assignees: await listAssignees(org) })),
);

taskRoutes.post(
    "/",
    notPlatformView,
    handle(201, async (org, req) => {
        const task = await createTask(org, actorOf(req), createTaskSchema.parse(req.body));
        await logActivity(req, {
            action: "task.created",
            category: "room",
            entityId: task.id,
            summary: `Reported ${task.kind === "REPAIR" ? "repair" : "task"} "${task.title}"${task.room ? ` in room ${task.room.roomNumber}` : ""}${task.assignee ? ` — assigned to ${task.assignee.name}` : ""}${task.roomOutOfService ? " (room out of service)" : ""}`,
        });
        return task;
    }),
);

taskRoutes.patch(
    "/:id",
    requireTasksManage,
    handle(200, async (org, req) => {
        const { id } = taskIdParamSchema.parse(req.params);
        const task = await updateTask(org, actorOf(req), id, updateTaskSchema.parse(req.body));
        await logActivity(req, {
            action: "task.updated",
            category: "room",
            entityId: task.id,
            summary: `Updated task "${task.title}"${task.assignee ? ` (assigned to ${task.assignee.name})` : ""}`,
        });
        return task;
    }),
);

taskRoutes.post(
    "/:id/:step",
    notPlatformView,
    handle(200, async (org, req) => {
        const { id } = taskIdParamSchema.parse(req.params);
        const { step } = taskStepSchema.parse(req.params);
        const { resolution } = taskStepBodySchema.parse(req.body ?? {});
        const { task, roomReleased } = await stepTask(org, actorOf(req), id, step, resolution);
        await logActivity(req, {
            action: `task.${step}`,
            category: "room",
            entityId: task.id,
            summary: `${STEP_VERB[step]} task "${task.title}"${roomReleased ? ` — room ${roomReleased} back to housekeeping` : ""}`,
        });
        return task;
    }),
);
