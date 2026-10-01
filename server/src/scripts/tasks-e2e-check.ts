// Runnable self-check for maintenance tasks: who may report / assign / move
// a task, repairs taking a room out of service and handing it back DIRTY,
// the occupied-room guard, list filters, and tenant isolation. Creates its
// own temporary users/organizations and deletes everything on exit:
//   pnpm check:tasks
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../core/errors.js";
import {
    createTask,
    listTasks,
    stepTask,
    updateTask,
    type TaskActor,
} from "../modules/tasks/task.service.js";
import { createTaskSchema } from "../modules/tasks/task.schema.js";
import type { TenantRole } from "../generated/prisma/enums.js";

const is = (status: number) => (err: unknown) =>
    err instanceof AppError && err.statusCode === status;

async function main() {
    const suffix = Date.now().toString(36);
    const createOrg = (tag: string) =>
        prisma.organization.create({
            data: {
                name: `E2E Tasks ${tag} ${suffix}`,
                slug: `e2e-tasks-${tag.toLowerCase()}-${suffix}`,
                city: "Dhaka",
                address: "x",
            },
        });
    const org = await createOrg("A");
    const otherOrg = await createOrg("B");
    const orgIds = [org.id, otherOrg.id];
    const userIds: string[] = [];
    async function member(orgId: string, role: TenantRole, canManage: boolean): Promise<TaskActor> {
        const user = await prisma.user.create({
            data: {
                id: randomUUID(),
                name: `${role} ${suffix}`,
                email: `${role}-${randomUUID()}@example.test`,
            },
        });
        userIds.push(user.id);
        await prisma.organizationMembership.create({
            data: { organizationId: orgId, userId: user.id, role },
        });
        return { userId: user.id, canManage };
    }
    const task = (input: Record<string, unknown>) => createTaskSchema.parse(input);

    try {
        const manager = await member(org.id, "MANAGER", true);
        const housekeeper = await member(org.id, "HOUSEKEEPER", false);
        const fixer = await member(org.id, "MAINTENANCE", false);
        const outsider = await member(otherOrg.id, "MANAGER", true);
        const roomType = await prisma.roomType.create({
            data: { organizationId: org.id, name: "Std", capacity: 2, basePrice: "1000" },
        });
        const room = await prisma.room.create({
            data: { organizationId: org.id, roomTypeId: roomType.id, roomNumber: "T1", floor: 1 },
        });

        // --- 1. Reporting and assigning ---
        const leak = await createTask(
            org.id,
            housekeeper,
            task({ kind: "REPAIR", title: "Tap leaking", roomId: room.id }),
        );
        assert.equal(leak.status, "OPEN");
        assert.equal(leak.createdBy?.id, housekeeper.userId);
        await assert.rejects(
            () =>
                createTask(
                    org.id,
                    housekeeper,
                    task({ kind: "OTHER", title: "x", assigneeId: fixer.userId }),
                ),
            is(403),
            "only a manager assigns someone else",
        );
        const self = await createTask(
            org.id,
            housekeeper,
            task({ kind: "CLEANING", title: "Deep clean", assigneeId: housekeeper.userId }),
        );
        assert.equal(self.assignee?.id, housekeeper.userId, "anyone may take a task themselves");
        await assert.rejects(
            () =>
                createTask(
                    org.id,
                    manager,
                    task({ kind: "OTHER", title: "x", assigneeId: outsider.userId }),
                ),
            is(404),
            "can't assign someone from another hotel",
        );
        console.log("✓ anyone reports; only managers assign others; assignees must be staff here");

        // --- 2. Repair takes the room out of service, closing hands it back DIRTY ---
        await assert.rejects(
            () =>
                createTask(
                    org.id,
                    manager,
                    task({
                        kind: "CLEANING",
                        title: "x",
                        roomId: room.id,
                        takeRoomOutOfService: true,
                    }),
                ),
            is(422),
        );
        const ac = await createTask(
            org.id,
            manager,
            task({
                kind: "REPAIR",
                title: "AC broken",
                roomId: room.id,
                priority: "URGENT",
                assigneeId: fixer.userId,
                takeRoomOutOfService: true,
            }),
        );
        assert.equal(ac.roomOutOfService, true);
        assert.equal(
            (await prisma.room.findUniqueOrThrow({ where: { id: room.id } })).status,
            "OUT_OF_SERVICE",
        );
        await assert.rejects(
            () => updateTask(org.id, manager, ac.id, { roomId: null }),
            is(409),
            "an out-of-service repair can't move off its room",
        );

        await assert.rejects(
            () => stepTask(org.id, housekeeper, ac.id, "start"),
            is(403),
            "not their task",
        );
        assert.equal((await stepTask(org.id, fixer, ac.id, "start")).task.status, "IN_PROGRESS");
        await assert.rejects(
            () => stepTask(org.id, fixer, ac.id, "cancel"),
            is(403),
            "cancel is manager-only",
        );
        const done = await stepTask(org.id, fixer, ac.id, "complete", "Replaced capacitor");
        assert.equal(done.task.status, "DONE");
        assert.equal(done.task.resolution, "Replaced capacitor");
        assert.equal(done.roomReleased, "T1");
        assert.equal(
            (await prisma.room.findUniqueOrThrow({ where: { id: room.id } })).status,
            "DIRTY",
        );
        await assert.rejects(() => stepTask(org.id, fixer, ac.id, "complete"), is(409));
        console.log("✓ repairs take the room out of service; closing returns it DIRTY");

        // --- 3. Occupied rooms can't be taken out of service ---
        const guest = await prisma.guest.create({
            data: { organizationId: org.id, name: "G", phone: "+8801700009999" },
        });
        await prisma.room.update({ where: { id: room.id }, data: { status: "CLEAN" } });
        await prisma.reservation.create({
            data: {
                organizationId: org.id,
                roomId: room.id,
                guestId: guest.id,
                guestName: "G",
                guestPhone: guest.phone,
                checkInDate: new Date("2030-01-01T00:00:00Z"),
                checkOutDate: new Date("2030-01-02T00:00:00Z"),
                nightlyRate: "1000",
                nightlyRates: ["1000"],
                status: "CHECKED_IN",
            },
        });
        await assert.rejects(
            () =>
                createTask(
                    org.id,
                    manager,
                    task({
                        kind: "REPAIR",
                        title: "x",
                        roomId: room.id,
                        takeRoomOutOfService: true,
                    }),
                ),
            is(409),
        );
        console.log("✓ a room with an in-house guest stays in service");

        // --- 4. Reopen, filters, isolation ---
        assert.equal((await stepTask(org.id, manager, ac.id, "reopen")).task.status, "OPEN");
        const open = await listTasks(org.id, manager.userId, { status: "open", mine: false });
        assert.equal(open[0]!.id, ac.id, "urgent first");
        assert.ok(open.some((t) => t.id === leak.id));
        const mine = await listTasks(org.id, housekeeper.userId, { status: "open", mine: true });
        assert.deepEqual(
            mine.map((t) => t.id),
            [self.id],
        );
        await stepTask(org.id, manager, leak.id, "cancel", "Duplicate");
        const closed = await listTasks(org.id, manager.userId, { status: "closed", mine: false });
        assert.deepEqual(
            closed.map((t) => t.id),
            [leak.id],
        );
        assert.equal(
            (await listTasks(otherOrg.id, outsider.userId, { status: "all", mine: false })).length,
            0,
        );
        await assert.rejects(() => stepTask(otherOrg.id, outsider, ac.id, "cancel"), is(404));
        console.log("✓ reopen, open/closed/mine filters, urgent first, tenant isolation");

        console.log("\nAll task checks passed.");
    } finally {
        await prisma.task.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.reservation.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.guest.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.room.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.roomType.deleteMany({ where: { organizationId: { in: orgIds } } });
        await prisma.organization.deleteMany({ where: { id: { in: orgIds } } });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
}

main()
    .catch((err) => {
        console.error(err);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
