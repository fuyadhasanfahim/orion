import type { NextFunction, Request, Response } from "express";
import { passwordResetOtpStatusQuerySchema } from "./password-reset-otp.schema.js";
import { peekPasswordResetOtpStatus } from "./password-reset-otp.rate-limiter.js";

// Read-only status for the forgot-password UI (remaining count, retry time).
// Never consumes an attempt and never reveals whether the email belongs to a
// real account — same enumeration stance as Better Auth's own reset-request
// endpoint, since the Redis counter is keyed by the submitted email string
// regardless of whether a user exists for it.
export async function getPasswordResetOtpStatusHandler(
    req: Request,
    res: Response,
    next: NextFunction,
): Promise<void> {
    try {
        const { email } = passwordResetOtpStatusQuerySchema.parse(req.query);
        const status = await peekPasswordResetOtpStatus(email);
        res.status(200).json(status);
    } catch (err) {
        next(err);
    }
}
