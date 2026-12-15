import { redis } from "../../lib/redis.js";

// Server-authoritative daily cap on password-reset OTP requests, isolated to
// its own Redis namespace so it can never interact with signup-verification
// or invitation OTP limits (those stay governed by Better Auth's own
// `allowedAttempts`, which this does not touch).
const TIMEZONE = "Asia/Dhaka";
const DAILY_LIMIT = 5;
const KEY_PREFIX = "password-reset-otp:daily";

export interface PasswordResetOtpRateLimitStatus {
    limit: number;
    used: number;
    remaining: number;
    retryAt: string;
    timezone: string;
}

export function normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
}

function dhakaDateParts(date: Date): { year: number; month: number; day: number } {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: TIMEZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).formatToParts(date);
    const byType = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    return { year: Number(byType.year), month: Number(byType.month), day: Number(byType.day) };
}

// Dhaka's UTC offset derived from Intl rather than hardcoded — Bangladesh has
// used a fixed UTC+6 with no DST since 2009, but this avoids baking that
// assumption in as a magic number.
function dhakaOffsetMinutes(date: Date): number {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: TIMEZONE,
        hourCycle: "h23",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
    }).formatToParts(date);
    const byType = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    const asUtcMs = Date.UTC(
        Number(byType.year),
        Number(byType.month) - 1,
        Number(byType.day),
        Number(byType.hour),
        Number(byType.minute),
        Number(byType.second),
    );
    return Math.round((asUtcMs - date.getTime()) / 60_000);
}

function dhakaDateKey(date: Date): string {
    const { year, month, day } = dhakaDateParts(date);
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// The next Asia/Dhaka calendar-day boundary after `now` — the exact instant
// the daily allowance resets, not a fixed 24h offset from the first request.
function nextDhakaMidnight(now: Date): Date {
    const offsetMinutes = dhakaOffsetMinutes(now);
    const { year, month, day } = dhakaDateParts(now);
    return new Date(Date.UTC(year, month - 1, day + 1) - offsetMinutes * 60_000);
}

function buildKey(normalizedEmail: string, now: Date): string {
    return `${KEY_PREFIX}:${normalizedEmail}:${dhakaDateKey(now)}`;
}

function toStatus(used: number, retryAt: Date): PasswordResetOtpRateLimitStatus {
    const clampedUsed = Math.min(Math.max(used, 0), DAILY_LIMIT);
    return {
        limit: DAILY_LIMIT,
        used: clampedUsed,
        remaining: Math.max(0, DAILY_LIMIT - clampedUsed),
        retryAt: retryAt.toISOString(),
        timezone: TIMEZONE,
    };
}

export interface ConsumeResult {
    allowed: boolean;
    status: PasswordResetOtpRateLimitStatus;
}

// Counts one password-reset OTP request attempt. INCR is atomic; EXPIRE is
// only set the moment a key is first created (used === 1), so two concurrent
// requests can't both read a stale pre-increment count and both slip through.
export async function consumePasswordResetOtpAttempt(email: string): Promise<ConsumeResult> {
    const now = new Date();
    const retryAt = nextDhakaMidnight(now);
    const key = buildKey(normalizeEmail(email), now);

    const used = await redis.incr(key);
    if (used === 1) {
        const ttlSeconds = Math.max(1, Math.ceil((retryAt.getTime() - now.getTime()) / 1000));
        await redis.expire(key, ttlSeconds);
    }

    if (used > DAILY_LIMIT) {
        return { allowed: false, status: toStatus(DAILY_LIMIT, retryAt) };
    }
    return { allowed: true, status: toStatus(used, retryAt) };
}

// Read-only — never increments. Lets the frontend learn the current
// remaining count (page load, refresh, revisit) without spending an attempt.
export async function peekPasswordResetOtpStatus(
    email: string,
): Promise<PasswordResetOtpRateLimitStatus> {
    const now = new Date();
    const retryAt = nextDhakaMidnight(now);
    const key = buildKey(normalizeEmail(email), now);
    const raw = await redis.get(key);
    return toStatus(raw ? Number(raw) : 0, retryAt);
}
