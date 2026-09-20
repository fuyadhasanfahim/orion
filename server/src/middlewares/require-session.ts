import type { NextFunction, Request, Response } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../lib/auth.js";
import { AppError } from "../core/errors.js";

export interface AuthedRequest extends Request {
    session: { userId: string; userEmail: string };
}

export async function requireSession(
    req: Request,
    _res: Response,
    next: NextFunction,
): Promise<void> {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });

    if (!session) {
        next(new AppError(401, "Authentication required"));
        return;
    }

    (req as AuthedRequest).session = { userId: session.user.id, userEmail: session.user.email };
    next();
}
