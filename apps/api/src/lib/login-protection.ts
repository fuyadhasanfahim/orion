import { createHash } from "node:crypto";
import { redis } from "./redis.js";
import { prisma } from "./prisma.js";
import { logger } from "../core/logger.js";
import { deliver, escapeHtml, orionEmail } from "./notify.js";
import { sendMail } from "./mailer.js";

// Account-takeover defences on top of Better Auth's per-IP rate limit:
// - lockout: MAX_FAILURES wrong passwords for one email within WINDOW lock
//   that email for LOCK_SECONDS, whatever IP the attempts come from
//   (credential stuffing rotates IPs). Applied to any email string, so it
//   never reveals whether an account exists.
// - new device: the first sign-in from a browser the account hasn't used
//   before sends the owner of the account an email.

export const MAX_FAILURES = 5;
const WINDOW_SECONDS = 15 * 60;
export const LOCK_SECONDS = 15 * 60;

const emailKey = (email: string) => createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 32);
const failKey = (email: string) => `login-fail:${emailKey(email)}`;
const lockKey = (email: string) => `login-lock:${emailKey(email)}`;

/** Seconds until the email can try again, or 0 when it isn't locked. */
export async function lockedForSeconds(email: string): Promise<number> {
    const ttl = await redis.ttl(lockKey(email));
    return ttl > 0 ? ttl : 0;
}

/** Counts a wrong password; locks the email once it reaches MAX_FAILURES. */
export async function recordFailedSignIn(email: string): Promise<void> {
    const failures = await redis.incr(failKey(email));
    if (failures === 1) await redis.expire(failKey(email), WINDOW_SECONDS);
    if (failures < MAX_FAILURES) return;

    await redis.multi().set(lockKey(email), "1", "EX", LOCK_SECONDS).del(failKey(email)).exec();
    logger.warn({ email: emailKey(email) }, "Sign-in locked after repeated failures");
    const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() }, select: { email: true } });
    if (user) {
        void deliver("lockout email", () =>
            sendMail({
                to: user.email,
                subject: "Orion: sign-in temporarily locked",
                html: orionEmail(
                    "Too many wrong passwords",
                    `<p>Someone entered the wrong password for your Orion account ${MAX_FAILURES} times, so sign-in is locked for ${LOCK_SECONDS / 60} minutes.</p>
<p>If this was you, wait and try again, or reset your password. If it wasn't, reset your password now.</p>`,
                    { label: "Reset password", path: "/forgot-password" },
                ),
            }),
        );
    }
}

export async function clearFailedSignIns(email: string): Promise<void> {
    await redis.del(failKey(email));
}

// ─── New device ─────────────────────────────────────────────────────────────

/** "Chrome on Windows" from a user agent — good enough for a security email. */
export function describeDevice(userAgent: string): string {
    const browser = /Edg\//.test(userAgent)
        ? "Edge"
        : /OPR\//.test(userAgent)
          ? "Opera"
          : /Chrome\//.test(userAgent)
            ? "Chrome"
            : /Firefox\//.test(userAgent)
              ? "Firefox"
              : /Safari\//.test(userAgent)
                ? "Safari"
                : "A browser";
    const os = /Android/.test(userAgent)
        ? "Android"
        : /iPhone|iPad/.test(userAgent)
          ? "iOS"
          : /Windows/.test(userAgent)
            ? "Windows"
            : /Mac OS X/.test(userAgent)
              ? "macOS"
              : /Linux/.test(userAgent)
                ? "Linux"
                : "an unknown system";
    return `${browser} on ${os}`;
}

export async function noteSignInDevice(userId: string, userAgent: string | null | undefined, ip: string | null | undefined): Promise<void> {
    try {
        const ua = (userAgent || "unknown").slice(0, 500);
        const fingerprint = createHash("sha256").update(ua).digest("hex");
        const existing = await prisma.loginDevice.findUnique({
            where: { userId_fingerprint: { userId, fingerprint } },
            select: { id: true },
        });
        if (existing) {
            await prisma.loginDevice.update({ where: { id: existing.id }, data: { lastSeenAt: new Date(), lastIp: ip ?? null } });
            return;
        }
        const known = await prisma.loginDevice.count({ where: { userId } });
        await prisma.loginDevice
            .create({ data: { userId, fingerprint, userAgent: ua, lastIp: ip ?? null } })
            // Two sessions created at once from the same new browser.
            .catch(() => undefined);
        // An account's very first device isn't "new".
        if (known === 0) return;

        const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
        if (!user) return;
        void deliver("new device email", () =>
            sendMail({
                to: user.email,
                subject: "New sign-in to your Orion account",
                html: orionEmail(
                    "New sign-in to your account",
                    `<p>Your Orion account was just signed in from a device it hasn't used before:</p>
<p><b>${escapeHtml(describeDevice(ua))}</b><br/>IP address: ${escapeHtml(ip ?? "unknown")}<br/>Time: ${new Date().toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })}</p>
<p>If this was you, there's nothing to do. If not, reset your password right away.</p>`,
                    { label: "Reset password", path: "/forgot-password" },
                ),
            }),
        );
    } catch (err) {
        logger.warn({ err }, "Failed to record sign-in device");
    }
}
