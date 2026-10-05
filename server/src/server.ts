import "./instrument.js";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./core/logger.js";
import { prisma } from "./lib/prisma.js";
import { redis } from "./lib/redis.js";
import { startSubscriptionReminderJob, stopSubscriptionReminderJob } from "./lib/subscription-reminders.js";

const app = createApp();

const server = app.listen(env.PORT, () => {
    logger.info(`Server listening on port ${env.PORT} [${env.NODE_ENV}]`);
});
startSubscriptionReminderJob();

async function shutdown(signal: string): Promise<void> {
    logger.info(`${signal} received, shutting down gracefully`);
    stopSubscriptionReminderJob();
    server.close(async () => {
        await Promise.allSettled([prisma.$disconnect(), redis.quit()]);
        logger.info("Shutdown complete");
        process.exit(0);
    });
    // close() waits for every open connection; a browser's idle keep-alive
    // sockets would hold it (and `tsx watch` restarts) open indefinitely.
    server.closeIdleConnections();
    setTimeout(() => {
        logger.warn("Forcing shutdown after 10s");
        process.exit(1);
    }, 10_000).unref();
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
