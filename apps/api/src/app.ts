import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import express, { type Express } from "express";
import helmet from "helmet";
import { toNodeHandler } from "better-auth/node";
import { AppModule } from "./app.module.js";
import { env, frontendOrigins } from "./config/env.js";
import { auth } from "./lib/auth.js";
import { ApiExceptionFilter, errorHandler } from "./core/api-exception.filter.js";
import { apiRateLimit } from "./middlewares/rate-limit.js";
import { requestLogger } from "./middlewares/request-logger.js";

export async function createApp(): Promise<NestExpressApplication> {
    const app = await NestFactory.create<NestExpressApplication>(AppModule, {
        bodyParser: false,
        logger: false,
        abortOnError: false,
    });

    // Behind Nginx/Cloudflare: use X-Forwarded-For for rate limits and logs.
    app.set("trust proxy", env.TRUST_PROXY);
    app.use(helmet());
    app.enableCors({ origin: frontendOrigins, credentials: true });

    // Better Auth owns this namespace and reads the raw request stream.
    const http: Express = app.getHttpAdapter().getInstance();
    http.all("/api/auth/*splat", toNodeHandler(auth));

    app.use(express.json({ limit: "100kb" }));
    app.use(requestLogger);
    app.use("/api", apiRateLimit);
    app.use(errorHandler);
    app.useGlobalFilters(new ApiExceptionFilter());

    return app;
}
