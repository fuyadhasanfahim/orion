import Redis from "ioredis";
import { env } from "../config/env.js";

export const redis = new Redis(env.REDIS_URL);

// Structurally matches better-auth's SecondaryStorage interface (get,
// getAndDelete, increment, set, delete); not imported directly since
// @better-auth/core is a transitive, not direct, dependency.
export const redisSecondaryStorage = {
    get: (key: string) => redis.get(key),
    set: (key: string, value: string, ttl?: number) =>
        ttl ? redis.set(key, value, "EX", ttl) : redis.set(key, value),
    delete: (key: string) => redis.del(key).then(() => undefined),
    getAndDelete: async (key: string) => {
        const value = await redis.get(key);
        if (value !== null) await redis.del(key);
        return value;
    },
    // ponytail: INCR+EXPIRE is two round trips, not atomic against a
    // concurrent read between them. Acceptable for auth rate limiting; move to
    // a Lua script (EVAL) if exact fixed-window counts become load-bearing.
    increment: async (key: string, ttl: number) => {
        const value = await redis.incr(key);
        if (value === 1) await redis.expire(key, ttl);
        return value;
    },
};
