import { prisma } from "./prisma.js";
import { logger } from "../core/logger.js";
import { getPlatformSettings } from "./platform-settings.js";
import { PLAN_LIMITS, PAID_PLANS, planPrice, type PaidPlan } from "./plans.js";
import { dhakaDate, emailMany, escapeHtml, hotelOwners, orionEmail, smsHotel, taka } from "./notify.js";

// Renewal reminders by email (and SMS to the hotel's phone when the gateway
// is set up): once when the trial/paid period enters its last `reminderDays`,
// once when it has ended. The in-app bell and banner nag daily on top.
//
// Safe to run often and on several instances: each send first "claims" the
// period by writing its end date onto the hotel with a conditional update,
// so exactly one run sends each reminder.

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

type Org = { id: string; name: string; plan: keyof typeof PLAN_LIMITS; subscriptionStatus: string; currentPeriodEnd: Date; monthlyFee: { toString(): string } };

async function payLine(org: Org): Promise<string> {
    const settings = await getPlatformSettings();
    const plan: PaidPlan = (PAID_PLANS as readonly string[]).includes(org.plan) ? (org.plan as PaidPlan) : "STARTER";
    const fee = Number(org.monthlyFee.toString()) || planPrice(plan, settings);
    const number = settings.bkashNumber
        ? `Send <b>${taka(fee)}</b> by bKash (${escapeHtml(settings.bkashAccountType)}) to <b>${escapeHtml(settings.bkashNumber)}</b>, then enter the transaction ID on the Subscription page.`
        : "Open the Subscription page to see how to pay.";
    return `<p>${PLAN_LIMITS[plan].label} plan: ${taka(fee)}/month. ${number}</p>`;
}

async function claim(
    orgId: string,
    periodEnd: Date,
    field: "reminderSentForPeriodEnd" | "expiryNoticeSentForPeriodEnd",
): Promise<boolean> {
    const { count } = await prisma.organization.updateMany({
        where: {
            id: orgId,
            currentPeriodEnd: periodEnd,
            OR: [{ [field]: null }, { [field]: { not: periodEnd } }],
        },
        data: { [field]: periodEnd },
    });
    return count === 1;
}

const SELECT = { id: true, name: true, plan: true, subscriptionStatus: true, currentPeriodEnd: true, monthlyFee: true } as const;

export async function runSubscriptionReminders(now: Date = new Date()): Promise<{ reminders: number; expiries: number }> {
    const settings = await getPlatformSettings();
    let reminders = 0;
    let expiries = 0;

    const endingSoon = (await prisma.organization.findMany({
        where: {
            subscriptionStatus: { not: "CANCELLED" },
            currentPeriodEnd: { gt: now, lte: new Date(now.getTime() + settings.reminderDays * DAY_MS) },
        },
        select: SELECT,
    })) as Org[];
    for (const org of endingSoon) {
        if (!(await claim(org.id, org.currentPeriodEnd, "reminderSentForPeriodEnd"))) continue;
        reminders++;
        const what = org.subscriptionStatus === "TRIALING" ? "free trial" : "Orion subscription";
        emailMany(
            (await hotelOwners(org.id)).map((o) => o.email),
            `${org.name}: your ${what} ends on ${dhakaDate(org.currentPeriodEnd)}`,
            orionEmail(
                `Your ${what} ends on ${dhakaDate(org.currentPeriodEnd)}`,
                `<p>To keep <b>${escapeHtml(org.name)}</b> running on Orion without a break, renew before then.</p>${await payLine(org)}`,
                { label: "Renew now", path: "/subscription" },
            ),
        );
        await smsHotel(org.id, `Orion: your ${what} for ${org.name} ends on ${dhakaDate(org.currentPeriodEnd)}. Renew from the Subscription page to avoid interruption.`);
    }

    // Ended within the last month and not told yet.
    const ended = (await prisma.organization.findMany({
        where: {
            subscriptionStatus: { not: "CANCELLED" },
            currentPeriodEnd: { lte: now, gt: new Date(now.getTime() - 30 * DAY_MS) },
        },
        select: SELECT,
    })) as Org[];
    for (const org of ended) {
        if (!(await claim(org.id, org.currentPeriodEnd, "expiryNoticeSentForPeriodEnd"))) continue;
        expiries++;
        const graceEnd = new Date(org.currentPeriodEnd.getTime() + settings.graceDays * DAY_MS);
        const inGrace = graceEnd > now;
        emailMany(
            (await hotelOwners(org.id)).map((o) => o.email),
            `${org.name}: your Orion subscription has ended`,
            orionEmail(
                "Your Orion subscription has ended",
                `<p>${
                    inGrace
                        ? `Everything keeps working until <b>${dhakaDate(graceEnd)}</b>. After that, Orion becomes read-only — you can see your data but not take bookings or payments.`
                        : "Orion is now read-only for your hotel — you can see your data but not take bookings or payments."
                }</p>${await payLine(org)}`,
                { label: "Renew now", path: "/subscription" },
            ),
        );
        await smsHotel(
            org.id,
            inGrace
                ? `Orion: your subscription for ${org.name} has ended. It stays active until ${dhakaDate(graceEnd)} — please renew.`
                : `Orion: your subscription for ${org.name} has ended and the hotel is now read-only. Please renew.`,
        );
    }
    return { reminders, expiries };
}

let timer: NodeJS.Timeout | null = null;

/** Hourly in the API process. A minute after boot, then every hour. */
export function startSubscriptionReminderJob(): void {
    const run = () =>
        runSubscriptionReminders()
            .then((r) => {
                if (r.reminders || r.expiries) logger.info(r, "Subscription reminders sent");
            })
            .catch((err: unknown) => logger.error({ err }, "Subscription reminder job failed"));
    setTimeout(run, 60_000).unref();
    timer = setInterval(run, HOUR_MS);
    timer.unref();
}

export function stopSubscriptionReminderJob(): void {
    if (timer) clearInterval(timer);
    timer = null;
}
