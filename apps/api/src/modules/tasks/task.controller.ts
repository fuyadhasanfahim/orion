import { optionalListPage } from "../../core/pagination.js";
import { Controller, Get, Post, Patch, Req, HttpCode } from "@nestjs/common";
import type { Request } from "express";
import { UseRequestGuards } from "../../core/request-guards.js";
import { ScopedController } from "../../core/scoped.controller.js";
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
    listTasksPage,
    stepTask,
    updateTask,
    type TaskActor,
} from "./task.service.js";
function actorOf(req: Request): TaskActor {
    const { tenant, session } = req as TenantScopedRequest;
    return { userId: session.userId, canManage: hasPermission(tenant.access, "tasks.manage") };
}

const STEP_VERB = {
    start: "Started",
    complete: "Completed",
    cancel: "Cancelled",
    reopen: "Reopened",
};

// Staff may report a task or advance their own. Platform view is read-only.
function requireTaskWriteAccess(req: Request): void {
    if ((req as TenantScopedRequest).tenant.access.mode === "PLATFORM_VIEW") {
        requireTasksManage(req);
    }
}

@Controller("api/tasks")
@UseRequestGuards(requireSession, requireTenantContext)
export class TaskController extends ScopedController {
    @Get()
    async listTasks(@Req() req: Request) {
        const { organizationId: org } = (req as TenantScopedRequest).tenant;
        const { rows: tasks, pagination } = await listTasksPage(org, actorOf(req).userId, taskListQuerySchema.parse(req.query), optionalListPage(req.query));
        return { tasks, pagination };
    }

    @Get("assignees")
    async listAssignees(@Req() req: Request) {
        const { organizationId: org } = (req as TenantScopedRequest).tenant;
        return { assignees: await listAssignees(org) };
    }

    @Post()
    @UseRequestGuards(requireTaskWriteAccess)
    async createTask(@Req() req: Request) {
        const { organizationId: org } = (req as TenantScopedRequest).tenant;
        const task = await createTask(org, actorOf(req), createTaskSchema.parse(req.body));
        await logActivity(req, {
            action: "task.created",
            category: "room",
            entityId: task.id,
            summary: `Reported ${task.kind === "REPAIR" ? "repair" : "task"} "${task.title}"${task.room ? ` in room ${task.room.roomNumber}` : ""}${task.assignee ? ` — assigned to ${task.assignee.name}` : ""}${task.roomOutOfService ? " (room out of service)" : ""}`,
        });
        return task;
    }

    @Patch(":id")
    @UseRequestGuards(requireTasksManage)
    async updateTask(@Req() req: Request) {
        const { organizationId: org } = (req as TenantScopedRequest).tenant;
        const { id } = taskIdParamSchema.parse(req.params);
        const task = await updateTask(org, actorOf(req), id, updateTaskSchema.parse(req.body));
        await logActivity(req, {
            action: "task.updated",
            category: "room",
            entityId: task.id,
            summary: `Updated task "${task.title}"${task.assignee ? ` (assigned to ${task.assignee.name})` : ""}`,
        });
        return task;
    }

    @Post(":id/:step")
    @HttpCode(200)
    @UseRequestGuards(requireTaskWriteAccess)
    async stepTask(@Req() req: Request) {
        const { organizationId: org } = (req as TenantScopedRequest).tenant;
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
    }
}
