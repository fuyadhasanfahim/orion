import type { NextFunction, Request, Response } from "express";
import { AppError } from "../core/errors.js";
import type { AuthedRequest } from "./require-session.js";

// Must run after requireSession. The source of truth is the database-backed
// User.platformRole read during that session lookup — never a client-
// supplied value, header, or email match.
export function requireSuperAdmin(req: Request, _res: Response, next: NextFunction): void {
    const { platformRole } = (req as AuthedRequest).session;
    if (platformRole !== "SUPER_ADMIN") {
        next(new AppError(403, "Super admin access required"));
        return;
    }
    next();
}
