import { prisma } from "../../lib/prisma.js";
import { addBusinessDays, businessDayStart, calendarDate, todayBusinessDate } from "../../lib/business-date.js";
import type { SubscriptionState } from "../../lib/subscription.js";
import { listOpenFolios } from "../billing/billing.service.js";

// The notification bell: live "needs attention" alerts worked out from the
// data on every request, so there's nothing to store or mark read on the
// server. The `id` changes when the situation changes (it carries the
// count), which is what the browser uses to show what's new.

export interface Alert {
    id: string;
    severity: "info" | "warning" | "critical";
    title: string;
    detail: string;
    href: string;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export async function listAlerts(
    organizationId: string,
    userId: string,
    show: {
        frontDesk: boolean;
        billing: boolean;
        tasks: boolean;
        // Owner-style oversight: voids, big discounts, cash that didn't add up.
        oversight?: boolean;
        // Set for whoever can pay for Orion (owner/admin).
        subscription?: SubscriptionState | null;
    },
): Promise<Alert[]> {
    const todayStr = todayBusinessDate();
    const today = calendarDate(todayStr);
    const soon = calendarDate(addBusinessDays(todayStr, 2));
    const open = { in: ["OPEN" as const, "IN_PROGRESS" as const] };

    const dayStart = businessDayStart(todayStr);
    const weekAgo = new Date(Date.now() - 7 * 86_400_000);
    const [arrivals, overdue, unconfirmed, roomsNotReady, myTasks, urgentTasks, folios, moneyEvents, cashFlags, pendingPayment] =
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
            show.oversight
                ? prisma.activityLog.count({
                      where: {
                          organizationId,
                          createdAt: { gte: dayStart },
                          OR: [
                              { action: { in: ["billing.payment_voided", "billing.invoice_voided"] } },
                              { action: "billing.discount_applied", metadata: { path: ["overLimit"], equals: true } },
                          ],
                      },
                  })
                : Promise.resolve(0),
            show.oversight
                ? prisma.activityLog.count({
                      where: {
                          organizationId,
                          action: "billing.shift_closed",
                          createdAt: { gte: weekAgo },
                          metadata: { path: ["flagged"], equals: true },
                      },
                  })
                : Promise.resolve(0),
            show.subscription
                ? prisma.subscriptionPaymentRequest.count({ where: { organizationId, status: "PENDING" } })
                : Promise.resolve(0),
        ]);
    const owing = folios.filter((f) => f.status === "CHECKED_OUT" && Number(f.balance) > 0);

    const alerts: (Alert | false)[] = [
        ...subscriptionAlerts(show.subscription ?? null, pendingPayment > 0, todayStr),
        moneyEvents > 0 && {
            id: `money-events:${todayStr}:${moneyEvents}`,
            severity: "warning",
            title: `${plural(moneyEvents, "void or large discount", "voids or large discounts")} today`,
            detail: "Money taken off bills today — check the activity log.",
            href: "/reports",
        },
        cashFlags > 0 && {
            id: `cash-flags:${cashFlags}`,
            severity: "critical",
            title: `${plural(cashFlags, "shift close")} with a cash mismatch`,
            detail: "Counted cash was off by more than your threshold in the last 7 days.",
            href: "/billing",
        },
        overdue > 0 &&
            show.frontDesk && {
                id: `overdue:${overdue}`,
                severity: "critical",
                title: `${plural(overdue, "guest")} past check-out`,
                detail: "Still checked in after their departure date — check out or extend.",
                href: "/dashboard",
            },
        roomsNotReady > 0 && {
            id: `rooms-not-ready:${todayStr}:${roomsNotReady}`,
            severity: "warning",
            title: `${plural(roomsNotReady, "arrival")} today waiting on a room`,
            detail: "The room isn't clean or inspected yet.",
            href: "/housekeeping",
        },
        arrivals > 0 &&
            show.frontDesk && {
                id: `arrivals:${todayStr}:${arrivals}`,
                severity: "info",
                title: `${plural(arrivals, "arrival")} expected today`,
                detail: "Not checked in yet.",
                href: "/dashboard",
            },
        unconfirmed > 0 &&
            show.frontDesk && {
                id: `unconfirmed:${todayStr}:${unconfirmed}`,
                severity: "warning",
                title: `${plural(unconfirmed, "booking")} still pending`,
                detail: "Arriving within two days but not confirmed.",
                href: "/reservations",
            },
        myTasks > 0 && {
            id: `my-tasks:${myTasks}`,
            severity: "info",
            title: `${plural(myTasks, "task")} assigned to you`,
            detail: "Open repairs or jobs with your name on them.",
            href: "/tasks",
        },
        urgentTasks > 0 &&
            show.tasks && {
                id: `urgent-tasks:${urgentTasks}`,
                severity: "critical",
                title: `${plural(urgentTasks, "urgent task")} open`,
                detail: "Marked urgent in Maintenance.",
                href: "/tasks",
            },
        owing.length > 0 && {
            id: `owing:${owing.length}`,
            severity: "warning",
            title: `${plural(owing.length, "departed guest")} still owe money`,
            detail: "Checked out with an unpaid folio balance.",
            href: "/billing",
        },
    ];
    return alerts.filter((a): a is Alert => Boolean(a));
}

// Re-raised every day while it applies (the date is in the id), so the bell
// keeps reminding whoever pays until it's sorted.
function subscriptionAlerts(state: SubscriptionState | null, paymentPending: boolean, today: string): Alert[] {
    if (!state) return [];
    if (paymentPending) {
        return [
            {
                id: `subscription-pending:${today}`,
                severity: "info",
                title: "Your payment is being verified",
                detail: "Orion is checking your transaction — usually within a few hours.",
                href: "/subscription",
            },
        ];
    }
    const days = state.daysLeft ?? 0;
    const trial = state.status === "TRIALING";
    switch (state.phase) {
        case "ending_soon":
            return [
                {
                    id: `subscription-ending:${today}`,
                    severity: "warning",
                    title: `${trial ? "Free trial" : "Subscription"} ends in ${plural(Math.max(days, 0), "day")}`,
                    detail: "Pay by bKash from the Subscription page to keep using Orion without a break.",
                    href: "/subscription",
                },
            ];
        case "grace":
            return [
                {
                    id: `subscription-grace:${today}`,
                    severity: "critical",
                    title: `${trial ? "Free trial" : "Subscription"} has ended — grace period`,
                    detail: `Everything still works until ${state.graceEndsAt?.slice(0, 10)}. Renew now to avoid read-only mode.`,
                    href: "/subscription",
                },
            ];
        case "expired":
            return [
                {
                    id: `subscription-expired:${today}`,
                    severity: "critical",
                    title: "Orion is read-only",
                    detail: "Your subscription expired. Renew to take bookings and payments again.",
                    href: "/subscription",
                },
            ];
        default:
            return [];
    }
}
