import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { Prisma } from "../generated/prisma/client.js";
import { AppError } from "../core/errors.js";
import { logger } from "../core/logger.js";
import { env } from "../config/env.js";

interface ErrorBody {
    error: {
        message: string;
        details?: unknown;
    };
}

export function errorHandler(
    err: unknown,
    req: Request,
    res: Response,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- required for Express to recognize this as an error middleware
    next: NextFunction,
): void {
    let statusCode = 500;
    let message = "Internal server error";
    let details: unknown;

    if (err instanceof AppError) {
        statusCode = err.statusCode;
        message = err.message;
    } else if (err instanceof ZodError) {
        statusCode = 422;
        message = "Invalid request data";
        details = err.issues;
    } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
        statusCode = 400;
        message = "Database request failed";
    } else if (err instanceof Error) {
        message = err.message;
    }

    if (statusCode >= 500) {
        logger.error({ err }, message);
    }

    const body: ErrorBody = {
        error: {
            message:
                env.NODE_ENV === "production" && statusCode >= 500
                    ? "Internal server error"
                    : message,
        },
    };
    if (details !== undefined) {
        body.error.details = details;
    }

    res.status(statusCode).json(body);
}
