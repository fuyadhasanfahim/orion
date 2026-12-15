import type { Request } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../lib/auth.js";
import { AppError } from "../core/errors.js";

export interface AuthedRequest extends Request {
    session: { userId: string; userEmail: string; userName: string; platformRole: string };
}

export async function requireSession(req: Request): Promise<void> {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });

    if (!session) {
        throw new AppError(401, "Authentication required");
    }

    if (session.user.adminPasswordChangeRequired || session.session.adminBootstrapSession) {
        throw new AppError(
            403,
            "Complete the Admin password setup first.",
            true,
            "ADMIN_PASSWORD_CHANGE_REQUIRED",
        );
    }

    const user = session.user;
    (req as AuthedRequest).session = {
        userId: user.id,
        userEmail: user.email,
        userName: user.name,
        platformRole: user.platformRole ?? "USER",
    };
}
