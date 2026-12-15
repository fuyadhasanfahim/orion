import { Catch, NotFoundException, type ArgumentsHost, type ExceptionFilter } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { Prisma } from "../generated/prisma/client.js";
import { AppError } from "./errors.js";
import { logger } from "./logger.js";
import { env } from "../config/env.js";
import { Sentry } from "../instrument.js";

// Postgres exclusion constraints (add_reservation_integrity_constraints
// migration) that back up app-level checks. The app checks normally run
// first and give a specific message; these only fire if something bypassed
// them, and are still a client-facing conflict, never a 400/500.
const CONSTRAINT_CONFLICT_MESSAGE: Record<string, string> = {
    reservation_no_overlap: "This room is not available for the selected dates.",
    reservation_one_checked_in_per_room: "This room already has a checked-in guest.",
    room_block_no_overlap: "This room already has a maintenance block in that period.",
};

function constraintConflictMessage(err: Prisma.PrismaClientKnownRequestError): string | undefined {
    const meta = JSON.stringify(err.meta ?? {});
    const name = Object.keys(CONSTRAINT_CONFLICT_MESSAGE).find((c) => meta.includes(c));
    return name && CONSTRAINT_CONFLICT_MESSAGE[name];
}

interface ErrorBody {
    error: {
        message: string;
        code?: string;
        details?: unknown;
    };
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
    catch(err: unknown, host: ArgumentsHost): void {
        const http = host.switchToHttp();
        sendError(err, http.getRequest<Request>(), http.getResponse<Response>());
    }
}

// Parser and global middleware errors occur before Nest's controllers.
export function errorHandler(err: unknown, req: Request, res: Response, next: NextFunction): void {
    if (res.headersSent) {
        next(err);
        return;
    }
    sendError(err, req, res);
}

function sendError(err: unknown, req: Request, res: Response): void {
    if (res.headersSent) return;

    let statusCode = 500;
    let message = "Internal server error";
    let details: unknown;
    let code: string | undefined;

    if (err instanceof AppError) {
        statusCode = err.statusCode;
        message = err.message;
        code = err.code;
    } else if (err instanceof NotFoundException) {
        statusCode = 404;
        message = `Route ${req.method} ${req.originalUrl} not found`;
    } else if (err instanceof ZodError) {
        statusCode = 422;
        message = "Invalid request data";
        details = err.issues;
    } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
        const conflict = constraintConflictMessage(err);
        statusCode = conflict ? 409 : 400;
        message = conflict ?? "Database request failed";
    } else if (err instanceof Error) {
        message = err.message;
    }

    if (statusCode >= 500) {
        logger.error({ err }, message);
        if (env.SENTRY_DSN)
            Sentry.captureException(err, {
                tags: { method: req.method, route: req.route?.path ?? req.path },
            });
    }

    const body: ErrorBody = {
        error: {
            message:
                env.NODE_ENV === "production" && statusCode >= 500
                    ? "Internal server error"
                    : message,
        },
    };
    if (code) body.error.code = code;
    if (details !== undefined) {
        body.error.details = details;
    }

    res.status(statusCode).json(body);
}
