import express, { type Application, type Request, type Response } from "express";
import cors from "cors";
import helmet from "helmet";
import { env } from "./config/env.js";
import { requestLogger } from "./middlewares/request-logger.js";
import { notFoundHandler } from "./middlewares/not-found.js";
import { errorHandler } from "./middlewares/error-handler.js";

export function createApp(): Application {
    const app: Application = express();

    app.use(helmet());
    app.use(cors({ origin: env.CORS_ORIGIN }));
    app.use(express.json());
    app.use(requestLogger);

    app.get("/health", (_req: Request, res: Response) => {
        res.status(200).json({ status: "ok", uptime: process.uptime() });
    });

    app.use(notFoundHandler);
    app.use(errorHandler);

    return app;
}
