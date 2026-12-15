import type { Request, RequestHandler, Response } from "express";
import { rateLimit as expressRateLimit, ipKeyGenerator } from "express-rate-limit";
import { RedisStore, type RedisReply } from "rate-limit-redis";
import { redis } from "../lib/redis.js";
import { AppError } from "../core/errors.js";
import { logger } from "../core/logger.js";
import type { AuthedRequest } from "./require-session.js";
import type { TenantScopedRequest } from "./require-tenant-context.js";

// API rate limits, counted in Redis so every server instance shares them.
// req.ip is the real client because of `trust proxy` (app.ts). If Redis is
// unreachable the limiter fails open — an outage of the counter store must
// not take the whole API down with it.

type Scope = "ip" | "user" | "tenant";

export interface RateLimitOptions {
    // Unique per limiter — the Redis key prefix.
    name: string;
    windowSeconds: number;
    max: number;
    // Who a hit counts against. "user"/"tenant" need requireSession /
    // requireTenantContext to have run; they fall back to the IP otherwise.
    by?: Scope;
}

function keyFor(req: Request, by: Scope): string {
    if (by === "tenant") {
        const orgId = (req as Partial<TenantScopedRequest>).tenant?.organizationId;
        if (orgId) return `org:${orgId}`;
    }
    if (by === "user" || by === "tenant") {
        const userId = (req as Partial<AuthedRequest>).session?.userId;
        if (userId) return `user:${userId}`;
    }
    return `ip:${ipKeyGenerator(req.ip ?? "unknown")}`;
}

function rateLimit({ name, windowSeconds, max, by = "ip" }: RateLimitOptions): RequestHandler {
    return expressRateLimit({
        windowMs: windowSeconds * 1000,
        limit: max,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        passOnStoreError: true,
        keyGenerator: (req) => keyFor(req, by),
        store: new RedisStore({
            prefix: `rl:${name}:`,
            sendCommand: (command: string, ...args: string[]) =>
                redis.call(command, ...args) as Promise<RedisReply>,
        }),
        handler: (req, _res, next, options) => {
            logger.warn({ limiter: name, key: keyFor(req, by), path: req.path }, "Rate limit hit");
            next(
                new AppError(
                    options.statusCode,
                    "Too many requests — please wait a moment and try again.",
                    true,
                    "RATE_LIMITED",
                ),
            );
        },
    });
}

// Keep the Redis-backed limiter and its response headers in Nest guards.
export function requestRateLimit(options: RateLimitOptions) {
    const middleware = rateLimit(options);
    return (req: Request, res: Response): Promise<void> =>
        new Promise((resolve, reject) => {
            void middleware(req, res, (err?: unknown) => {
                if (err) reject(err);
                else resolve();
            });
        });
}

// Shared limiters.
// Every API call from one IP: generous for a busy front desk behind one NAT.
export const apiRateLimit = rateLimit({ name: "api", windowSeconds: 60, max: 600 });
// Unauthenticated endpoints outside Better Auth (invitation token lookup and
// account setup, reset-code status) — token guessing and abuse targets.
export const publicRateLimit = requestRateLimit({ name: "public", windowSeconds: 60, max: 20 });
// Expensive reads: reports, exports, search.
export const heavyReadRateLimit = requestRateLimit({
    name: "heavy-read",
    windowSeconds: 60,
    max: 60,
    by: "user",
});
