import "./instrument.js";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./core/logger.js";
import { prisma } from "./lib/prisma.js";
import { redis } from "./lib/redis.js";
import {
    startSubscriptionReminderJob,
    stopSubscriptionReminderJob,
} from "./lib/subscription-reminders.js";

async function bootstrap(): Promise<void> {
    const app = await createApp();
    await app.listen(env.PORT);
    logger.info(`Server listening on port ${env.PORT} [${env.NODE_ENV}]`);
    startSubscriptionReminderJob();

    let shuttingDown = false;
    async function shutdown(signal: string): Promise<void> {
        if (shuttingDown) return;
        shuttingDown = true;

        logger.info(`${signal} received, shutting down gracefully`);
        stopSubscriptionReminderJob();
        setTimeout(() => {
            logger.warn("Forcing shutdown after 10s");
            process.exit(1);
        }, 10_000).unref();

        try {
            await app.close();
            await Promise.allSettled([prisma.$disconnect(), redis.quit()]);
            logger.info("Shutdown complete");
            process.exit(0);
        } catch (err) {
            logger.error({ err }, "Shutdown failed");
            process.exit(1);
        }
    }

    process.once("SIGTERM", () => void shutdown("SIGTERM"));
    process.once("SIGINT", () => void shutdown("SIGINT"));
}

void bootstrap().catch((err: unknown) => {
    logger.error({ err }, "Server startup failed");
    process.exit(1);
});
