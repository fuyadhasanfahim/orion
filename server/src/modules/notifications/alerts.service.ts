import { prisma } from "../../lib/prisma.js";
import { addBusinessDays, calendarDate, todayBusinessDate } from "../../lib/business-date.js";
import { listOpenFolios } from "../billing/billing.service.js";

// The notification bell: live "needs attention" alerts worked out from the
// data on every request, so there's nothing to store or mark read on the
// server. The `id` changes when the situation changes (it carries the
// count), which is what the browser uses to show what's new.

export interface Alert {
    id: string;
    // Stable kind + count, so the client can word it in the viewer's language.
    kind: string;
    count: number;
    severity: "info" | "warning" | "critical";
    title: string;
    detail: string;
    href: string;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export async function listAlerts(
    organizationId: string,
    userId: string,
    show: { frontDesk: boolean; billing: boolean; tasks: boolean },
): Promise<Alert[]> {
    const todayStr = todayBusinessDate();
    const today = calendarDate(todayStr);
    const soon = calendarDate(addBusinessDays(todayStr, 2));
    const open = { in: ["OPEN" as const, "IN_PROGRESS" as const] };

    const [arrivals, overdue, unconfirmed, roomsNotReady, myTasks, urgentTasks, folios] =
        await Promise.all([
            prisma.reservation.count({
                where: {
                    organizationId,
                    checkInDate: today,
                    status: { in: ["PENDING", "CONFIRMED"] },
                },
            }),
            prisma.reservation.count({
                where: { organizationId, status: "CHECKED_IN", checkOutDate: { lt: today } },
            }),
            prisma.reservation.count({
                where: {
                    organizationId,
                    status: "PENDING",
                    checkInDate: { gte: today, lte: soon },
                },
            }),
            // Arrivals today whose room isn't ready yet — housekeeping's priority.
            prisma.reservation.count({
                where: {
                    organizationId,
                    checkInDate: today,
                    status: { in: ["PENDING", "CONFIRMED"] },
                    room: { status: { notIn: ["CLEAN", "INSPECTED"] } },
                },
            }),
            prisma.task.count({ where: { organizationId, assigneeId: userId, status: open } }),
            prisma.task.count({ where: { organizationId, priority: "URGENT", status: open } }),
            show.billing ? listOpenFolios(organizationId) : Promise.resolve([]),
        ]);
    const owing = folios.filter((f) => f.status === "CHECKED_OUT" && Number(f.balance) > 0);

    const alerts: (Alert | false)[] = [
        overdue > 0 &&
            show.frontDesk && {
                id: `overdue:${overdue}`,
                kind: "overdue",
                count: overdue,
                severity: "critical",
                title: `${plural(overdue, "guest")} past check-out`,
                detail: "Still checked in after their departure date — check out or extend.",
                href: "/dashboard",
            },
        roomsNotReady > 0 && {
            id: `rooms-not-ready:${todayStr}:${roomsNotReady}`,
            kind: "rooms-not-ready",
            count: roomsNotReady,
            severity: "warning",
            title: `${plural(roomsNotReady, "arrival")} today waiting on a room`,
            detail: "The room isn't clean or inspected yet.",
            href: "/housekeeping",
        },
        arrivals > 0 &&
            show.frontDesk && {
                id: `arrivals:${todayStr}:${arrivals}`,
                kind: "arrivals",
                count: arrivals,
                severity: "info",
                title: `${plural(arrivals, "arrival")} expected today`,
                detail: "Not checked in yet.",
                href: "/dashboard",
            },
        unconfirmed > 0 &&
            show.frontDesk && {
                id: `unconfirmed:${todayStr}:${unconfirmed}`,
                kind: "unconfirmed",
                count: unconfirmed,
                severity: "warning",
                title: `${plural(unconfirmed, "booking")} still pending`,
                detail: "Arriving within two days but not confirmed.",
                href: "/reservations",
            },
        myTasks > 0 && {
            id: `my-tasks:${myTasks}`,
            kind: "my-tasks",
            count: myTasks,
            severity: "info",
            title: `${plural(myTasks, "task")} assigned to you`,
            detail: "Open repairs or jobs with your name on them.",
            href: "/tasks",
        },
        urgentTasks > 0 &&
            show.tasks && {
                id: `urgent-tasks:${urgentTasks}`,
                kind: "urgent-tasks",
                count: urgentTasks,
                severity: "critical",
                title: `${plural(urgentTasks, "urgent task")} open`,
                detail: "Marked urgent in Maintenance.",
                href: "/tasks",
            },
        owing.length > 0 && {
            id: `owing:${owing.length}`,
            kind: "owing",
            count: owing.length,
            severity: "warning",
            title: `${plural(owing.length, "departed guest")} still owe money`,
            detail: "Checked out with an unpaid folio balance.",
            href: "/billing",
        },
    ];
    return alerts.filter((a): a is Alert => Boolean(a));
}
