import { prisma } from "./prisma.js";
import { sendMail } from "./mailer.js";
import { sendSms, smsConfigured } from "./sms.js";
import { normalizeBangladeshPhone } from "./phone.js";
import { logger } from "../core/logger.js";
import { env } from "../config/env.js";

// Orion → hotel owner / Super Admin messages (subscription, security, fraud
// alerts). Delivery is best effort and off the request path: SMTP can take
// seconds, and the action that triggered the message already happened, so a
// failure is logged, never thrown.

export function escapeHtml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

/** Wraps already-escaped body HTML in Orion's plain email frame. */
export function orionEmail(title: string, bodyHtml: string, action?: { label: string; path: string; app?: "admin" }): string {
    const origin = action?.app === "admin" ? env.ADMIN_FRONTEND_URL : env.FRONTEND_URL;
    const button = action
        ? `<p style="margin:24px 0"><a href="${escapeHtml(new URL(action.path, origin).href)}" style="background:#111827;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:600">${escapeHtml(action.label)}</a></p>`
        : "";
    return `<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:560px;margin:0 auto;color:#111827;line-height:1.55">
<p style="font-weight:700;font-size:18px;margin:0 0 16px">Orion</p>
<h2 style="font-size:18px;margin:0 0 12px">${escapeHtml(title)}</h2>
${bodyHtml}${button}
<hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0"/>
<p style="font-size:12px;color:#6b7280">You're receiving this because of your Orion account.</p>
</div>`;
}

export async function deliver(label: string, send: () => Promise<unknown>): Promise<void> {
    try {
        await send();
    } catch (err) {
        logger.warn({ err, label }, "Notification delivery failed");
    }
}

/** Queues the email to each address and returns at once. */
export function emailMany(to: string[], subject: string, html: string): void {
    for (const address of new Set(to)) void deliver(subject, () => sendMail({ to: address, subject, html }));
}

/** The hotel's owners — who subscription and fraud alerts go to. */
export async function hotelOwners(organizationId: string): Promise<{ name: string; email: string }[]> {
    const rows = await prisma.organizationMembership.findMany({
        where: { organizationId, role: "OWNER" },
        select: { user: { select: { name: true, email: true } } },
    });
    return rows.map((r) => r.user);
}

export async function superAdminEmails(): Promise<string[]> {
    const rows = await prisma.user.findMany({ where: { platformRole: "SUPER_ADMIN" }, select: { email: true } });
    return rows.map((r) => r.email);
}

/** Text to the hotel's own phone number, when the SMS gateway is set up. */
export async function smsHotel(organizationId: string, message: string): Promise<void> {
    if (!smsConfigured()) return;
    const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { phone: true } });
    const phone = org?.phone ? normalizeBangladeshPhone(org.phone) : null;
    if (phone) await deliver("sms", () => sendSms(phone, message));
}

export const taka = (amount: number | string) =>
    `Tk ${Number(amount).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export const dhakaDate = (date: Date | string) =>
    new Date(date).toLocaleDateString("en-GB", { timeZone: "Asia/Dhaka", day: "numeric", month: "short", year: "numeric" });
