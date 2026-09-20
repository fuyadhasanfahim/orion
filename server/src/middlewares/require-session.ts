import type { NextFunction, Request, Response } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../lib/auth.js";
import { AppError } from "../core/errors.js";

export interface AuthedRequest extends Request {
    session: { userId: string; userEmail: string; userName: string; platformRole: string };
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

    const user = session.user as typeof session.user & { platformRole?: string };
    (req as AuthedRequest).session = {
        userId: user.id,
        userEmail: user.email,
        userName: user.name,
        platformRole: user.platformRole ?? "USER",
    };
    next();
}
