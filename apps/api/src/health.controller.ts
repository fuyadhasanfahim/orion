import { Controller, Get, Res } from "@nestjs/common";
import type { Response } from "express";
import { prisma } from "./lib/prisma.js";
import { redis } from "./lib/redis.js";

@Controller()
export class HealthController {
    @Get("health")
    liveness() {
        return { status: "ok", uptime: process.uptime() };
    }

    @Get("ready")
    async readiness(@Res({ passthrough: true }) res: Response) {
        // ioredis queues commands while disconnected, so bound the probe wait.
        const timeout = () => new Promise((_, reject) => setTimeout(reject, 2000).unref());
        const [db, cache] = await Promise.allSettled([
            Promise.race([prisma.$queryRaw`SELECT 1`, timeout()]),
            Promise.race([redis.ping(), timeout()]),
        ]);
        const checks = { db: db.status === "fulfilled", redis: cache.status === "fulfilled" };
        const ok = checks.db && checks.redis;
        res.status(ok ? 200 : 503);
        return { status: ok ? "ok" : "unavailable", checks };
    }
}
