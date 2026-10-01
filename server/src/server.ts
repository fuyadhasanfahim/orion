import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./core/logger.js";
import { prisma } from "./lib/prisma.js";

const app = createApp();

const server = app.listen(env.PORT, () => {
    logger.info(`Server listening on port ${env.PORT} [${env.NODE_ENV}]`);
});

async function shutdown(signal: string): Promise<void> {
    logger.info(`${signal} received, shutting down gracefully`);
    server.close(async () => {
        await prisma.$disconnect();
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
