import { Router } from "express";
import { getPasswordResetOtpStatusHandler } from "./password-reset-otp.controller.js";
import { publicRateLimit } from "../../middlewares/rate-limit.js";

export const passwordResetOtpRoutes: Router = Router();

// No session required — this is consulted from the logged-out
// forgot-password flow, same as Better Auth's own reset-request endpoint.
passwordResetOtpRoutes.get("/status", publicRateLimit, getPasswordResetOtpStatusHandler);
