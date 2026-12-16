import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createApp } from "../app.js";
import { env } from "../config/env.js";
import type { TenantRole } from "../generated/prisma/enums.js";
import { logger } from "../core/logger.js";
import { addBusinessDays, calendarDate, todayBusinessDate } from "../lib/business-date.js";
import { prisma } from "../lib/prisma.js";
import { redis } from "../lib/redis.js";
import { createVerifiedUser } from "./seed-users.js";

async function main() {
    logger.level = "warn";
    const suffix = randomUUID();
    const password = randomUUID();
    const users: string[] = [];
    const hotels: string[] = [];
    const app = await createApp();
    try {
        await app.listen(0, "127.0.0.1");
        const origin = env.CORS_ORIGIN[0] ?? env.FRONTEND_URL;
        const url = await app.getUrl();
        async function hotel(label: string) {
            const { id } = await prisma.organization.create({
                data: {
                    name: `Leave check ${label}`,
                    slug: `leave-${label}-${suffix}`,
                    city: "Dhaka",
                    address: "Test",
                },
            });
            hotels.push(id);
            return id;
        }
        async function signIn(organizationId: string, role: TenantRole, name: string) {
            const email = `${name.toLowerCase()}-${suffix}@example.test`;
            const userId = await createVerifiedUser(email, name, password);
            users.push(userId);
            const membership = await prisma.organizationMembership.create({
                data: { organizationId, userId, role },
            });
            const response = await fetch(`${url}/api/auth/sign-in/email`, {
                method: "POST",
                headers: { origin, "content-type": "application/json" },
                body: JSON.stringify({ email, password }),
            });
            assert.equal(response.status, 200, `sign in as ${name}`);
            const cookie = response.headers
                .getSetCookie()
                .map((value) => value.split(";", 1)[0])
                .join("; ");
            assert.ok(cookie);
            return { membership, cookie };
        }
        async function call<T = unknown>(
            cookie: string,
            path: string,
            expected: number,
            method = "GET",
            body?: unknown,
        ): Promise<T> {
            const response = await fetch(`${url}${path}`, {
                method,
                headers: { origin, cookie, "content-type": "application/json" },
                body: JSON.stringify(body),
            });
            const result = await response.json();
            assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(result)}`);
            return result;
        }

        const firstHotel = await hotel("first");
        const otherHotel = await hotel("other");
        const admin = await signIn(firstHotel, "ADMIN", "Applicant");
        const staff = await signIn(firstHotel, "HOUSEKEEPER", "Staff");
        const reviewer = await signIn(firstHotel, "MANAGER", "Reviewer");
        const outsider = await signIn(otherHotel, "OWNER", "Outsider");
        await prisma.memberPermission.createMany({
            data: [
                {
                    organizationId: firstHotel,
                    membershipId: admin.membership.id,
                    permission: "leave.approve",
                    granted: false,
                },
                {
                    organizationId: firstHotel,
                    membershipId: reviewer.membership.id,
                    permission: "leave.approve",
                    granted: true,
                },
            ],
        });
        const linked = await prisma.employee.create({
            data: {
                organizationId: firstHotel,
                membershipId: staff.membership.id,
                name: "Staff",
                requireCheckIn: true,
            },
        });
        const offline = await prisma.employee.create({
            data: { organizationId: firstHotel, name: "Offline Employee" },
        });
        const foreign = await prisma.employee.create({
            data: { organizationId: otherHotel, name: "Other Hotel" },
        });
        const today = todayBusinessDate();
        const input = {
            type: "SICK",
            startDate: today,
            endDate: today,
            subject: "Medical leave",
            description: "Taking a day to recover.",
        };
        await prisma.employeeAttendance.create({
            data: { employeeId: linked.id, date: calendarDate(today), status: "PRESENT" },
        });

        await call("", "/api/leave", 401);
        await call(staff.cookie, "/api/leave", 403, "POST", { ...input, employeeId: offline.id });
        await call(admin.cookie, "/api/leave", 404, "POST", { ...input, employeeId: foreign.id });
        await call(staff.cookie, "/api/leave", 422, "POST", {
            ...input,
            endDate: addBusinessDays(today, -1),
        });
        const own = await call<{ id: string }>(staff.cookie, "/api/leave", 201, "POST", input);
        function submitForOfflineEmployee() {
            return fetch(`${url}/api/leave`, {
                method: "POST",
                headers: { origin, cookie: admin.cookie, "content-type": "application/json" },
                body: JSON.stringify({ ...input, employeeId: offline.id }),
            });
        }
        const duplicate = await Promise.all([
            submitForOfflineEmployee(),
            submitForOfflineEmployee(),
        ]);
        assert.deepEqual(duplicate.map(({ status }) => status).sort(), [201, 409]);
        const delegated = (await duplicate.find(({ status }) => status === 201)!.json()) as {
            id: string;
            employee: { id: string };
        };
        assert.equal(delegated.employee.id, offline.id);

        const staffList = await call<{ requests: { id: string }[] }>(
            staff.cookie,
            "/api/leave",
            200,
        );
        assert.deepEqual(
            staffList.requests.map(({ id }) => id),
            [own.id],
        );
        const delegateList = await call<{ requests: { id: string }[] }>(
            admin.cookie,
            "/api/leave",
            200,
        );
        assert.deepEqual(
            delegateList.requests.map(({ id }) => id),
            [delegated.id],
        );
        async function pending(cookie: string, count: number) {
            const { leavePendingCount, alerts } = await call<{
                leavePendingCount: number;
                alerts: { href: string }[];
            }>(cookie, "/api/notifications", 200);
            assert.equal(leavePendingCount, count);
            assert.equal(
                alerts.some(({ href }) => href === "/leave?view=pending"),
                count > 0,
            );
        }
        await pending(reviewer.cookie, 2);
        await pending(admin.cookie, 0);
        await pending(outsider.cookie, 0);

        const attendance = `/api/employees/${linked.id}/attendance/${today}`;
        const ownDecision = `/api/leave/${own.id}/decision`;
        assert.equal(
            (await call<{ status: string }>(admin.cookie, attendance, 200)).status,
            "PRESENT",
        );
        await call(admin.cookie, ownDecision, 403, "PATCH", { status: "APPROVED" });
        await call(outsider.cookie, ownDecision, 404, "PATCH", { status: "APPROVED" });
        await call(reviewer.cookie, ownDecision, 200, "PATCH", { status: "APPROVED" });
        await call(reviewer.cookie, ownDecision, 409, "PATCH", { status: "REJECTED" });
        const approved = await call<{ status: string; approvedLeave: boolean }>(
            admin.cookie,
            attendance,
            200,
        );
        assert.equal(approved.status, "LEAVE");
        assert.equal(approved.approvedLeave, true);
        const checkIn = await call<{ status: string }>(
            staff.cookie,
            "/api/tenant/check-in",
            200,
            "POST",
        );
        assert.equal(checkIn.status, "LEAVE");
        const stored = await prisma.employeeAttendance.findUniqueOrThrow({
            where: { employeeId_date: { employeeId: linked.id, date: calendarDate(today) } },
        });
        assert.equal(stored.status, "PRESENT");
        await pending(reviewer.cookie, 1);
        await call(reviewer.cookie, `/api/leave/${delegated.id}/decision`, 200, "PATCH", {
            status: "REJECTED",
        });
        await pending(reviewer.cookie, 0);
        const rejectedAttendance = await call<{ status: string | null }>(
            admin.cookie,
            `/api/employees/${offline.id}/attendance/${today}`,
            200,
        );
        assert.equal(rejectedAttendance.status, null);
        console.log(
            "Leave HTTP checks passed: self-service, delegated submission, permissions, tenant isolation, notifications and attendance.",
        );
    } finally {
        await app.close();
        await prisma.organization.deleteMany({ where: { id: { in: hotels } } });
        await prisma.user.deleteMany({ where: { id: { in: users } } });
        await Promise.allSettled([prisma.$disconnect(), redis.quit()]);
    }
}

void main().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
});
