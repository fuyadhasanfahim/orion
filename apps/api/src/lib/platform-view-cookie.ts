import { createHmac, timingSafeEqual } from "node:crypto";
import type { Request, Response } from "express";
import { env } from "../config/env.js";

// Server-authoritative "Super Admin is viewing organization X" context. The
// cookie only ever carries an organizationId bound to the specific admin's
// userId and signed with BETTER_AUTH_SECRET — it is never trusted on its own.
// Every read re-checks the live session's platformRole (see tenant.service.ts
// and require-super-admin.ts) before this value is allowed to do anything.
const COOKIE_NAME = "orion_platform_view";
const MAX_AGE_MS = 1000 * 60 * 60 * 4;

function sign(payload: string): string {
    return createHmac("sha256", env.BETTER_AUTH_SECRET).update(payload).digest("hex");
}

function parseCookieHeader(header: string | undefined): Record<string, string> {
    const cookies: Record<string, string> = {};
    if (!header) return cookies;
    for (const part of header.split(";")) {
        const separatorIndex = part.indexOf("=");
        if (separatorIndex === -1) continue;
        const key = part.slice(0, separatorIndex).trim();
        const value = part.slice(separatorIndex + 1).trim();
        if (key) cookies[key] = decodeURIComponent(value);
    }
    return cookies;
}

function setSignedOrgCookie(
    res: Response,
    name: string,
    userId: string,
    organizationId: string,
    maxAge: number,
): void {
    const payload = `${userId}:${organizationId}`;
    res.cookie(name, `${payload}:${sign(payload)}`, {
        httpOnly: true,
        sameSite: "lax",
        secure: env.NODE_ENV === "production",
        path: "/",
        domain: env.AUTH_COOKIE_DOMAIN,
        maxAge,
    });
}

// Returns the organizationId only when the cookie is present, correctly
// signed, and bound to this exact authenticated user's userId. A tampered
// value, or one carried over from a different account, fails verification
// and yields null rather than an organization ID.
function readSignedOrgCookie(req: Request, name: string, userId: string): string | null {
    const raw = parseCookieHeader(req.headers.cookie)[name];
    if (!raw) return null;

    const lastColon = raw.lastIndexOf(":");
    if (lastColon === -1) return null;
    const payload = raw.slice(0, lastColon);
    const signature = raw.slice(lastColon + 1);

    const expected = Buffer.from(sign(payload));
    const actual = Buffer.from(signature);
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

    const [boundUserId, organizationId] = payload.split(":");
    if (boundUserId !== userId || !organizationId) return null;
    return organizationId;
}

export function setPlatformViewCookie(
    res: Response,
    adminUserId: string,
    organizationId: string,
): void {
    setSignedOrgCookie(res, COOKIE_NAME, adminUserId, organizationId, MAX_AGE_MS);
}

export function clearPlatformViewCookie(res: Response): void {
    res.clearCookie(COOKIE_NAME, { path: "/", domain: env.AUTH_COOKIE_DOMAIN });
}

export function readPlatformViewOrganizationId(req: Request, adminUserId: string): string | null {
    return readSignedOrgCookie(req, COOKIE_NAME, adminUserId);
}

// ─── Active hotel (staff who belong to several) ────────────────────────────
// Which of the user's hotels they're working in. Only a preference — the
// tenant context still requires a real membership in that hotel and falls
// back to the first one otherwise.
const ACTIVE_HOTEL_COOKIE = "orion_active_hotel";
const ACTIVE_HOTEL_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 365;

export function setActiveHotelCookie(res: Response, userId: string, organizationId: string): void {
    setSignedOrgCookie(res, ACTIVE_HOTEL_COOKIE, userId, organizationId, ACTIVE_HOTEL_MAX_AGE_MS);
}

export function readActiveHotelId(req: Request, userId: string): string | null {
    return readSignedOrgCookie(req, ACTIVE_HOTEL_COOKIE, userId);
}
