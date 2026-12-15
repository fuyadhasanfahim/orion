import { Controller, Get, Req } from "@nestjs/common";
import type { Request } from "express";
import { UseRequestGuards } from "../../core/request-guards.js";
import { publicRateLimit } from "../../middlewares/rate-limit.js";
import { passwordResetOtpStatusQuerySchema } from "./password-reset-otp.schema.js";
import { peekPasswordResetOtpStatus } from "./password-reset-otp.rate-limiter.js";

@Controller("api/password-reset-otp")
export class PasswordResetOtpController {
    // No session required — this is consulted from the logged-out
    // forgot-password flow, same as Better Auth's own reset-request endpoint.
    @Get("status")
    @UseRequestGuards(publicRateLimit)
    async getPasswordResetOtpStatus(@Req() req: Request) {
        const { email } = passwordResetOtpStatusQuerySchema.parse(req.query);
        const status = await peekPasswordResetOtpStatus(email);
        return status;
    }
}
