import { betterAuth } from "better-auth";
import { captcha, emailOTP } from "better-auth/plugins";
import { createAuthMiddleware, APIError } from "better-auth/api";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { env } from "../config/env.js";
import { prisma } from "./prisma.js";
import { redisSecondaryStorage } from "./redis.js";
import { sendMail } from "./mailer.js";
import { consumePasswordResetOtpAttempt } from "../modules/password-reset-otp/password-reset-otp.rate-limiter.js";
import {
    clearFailedSignIns,
    lockedForSeconds,
    noteSignInDevice,
    recordFailedSignIn,
} from "./login-protection.js";

// Bot protection on the endpoints that cost money or mail (sign-up sends a
// verification email, reset sends a code). Off until the Turnstile keys are
// set; the dashboard shows the widget when NEXT_PUBLIC_TURNSTILE_SITE_KEY is.
const captchaPlugins = env.TURNSTILE_SECRET_KEY
    ? [
          captcha({
              provider: "cloudflare-turnstile",
              secretKey: env.TURNSTILE_SECRET_KEY,
              endpoints: ["/sign-up/email", "/email-otp/request-password-reset"],
          }),
      ]
    : [];

const OTP_EMAIL_SUBJECT: Record<string, string> = {
    "sign-in": "Your Orion sign-in code",
    "email-verification": "Verify your Orion email",
    "forget-password": "Reset your Orion password",
    "change-email": "Confirm your new Orion email",
};

function otpEmailHtml(otp: string): string {
    return `<p>Your verification code is:</p><h2 style="letter-spacing:4px">${otp}</h2><p>This code expires in 5 minutes. If you did not request this, you can ignore this email.</p>`;
}

export const auth = betterAuth({
    database: prismaAdapter(prisma, { provider: "postgresql" }),
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    trustedOrigins: env.CORS_ORIGIN ? [env.CORS_ORIGIN] : [],
    secondaryStorage: redisSecondaryStorage,
    // Per-IP limits, shared across instances through Redis. Tighter on the
    // endpoints that guess passwords or send email/OTPs.
    rateLimit: {
        enabled: env.NODE_ENV !== "test",
        storage: "secondary-storage",
        window: 60,
        max: 100,
        customRules: {
            "/sign-in/email": { window: 60, max: 10 },
            "/sign-up/email": { window: 3600, max: 10 },
            "/email-otp/send-verification-otp": { window: 60, max: 3 },
            "/email-otp/request-password-reset": { window: 60, max: 3 },
            "/email-otp/verify-email": { window: 60, max: 10 },
            "/email-otp/reset-password": { window: 60, max: 10 },
        },
    },
    advanced: {
        // Which header carries the real client IP behind your proxy
        // (e.g. "cf-connecting-ip" behind Cloudflare, "x-real-ip" behind Nginx).
        ...(env.AUTH_IP_HEADERS.length ? { ipAddress: { ipAddressHeaders: env.AUTH_IP_HEADERS } } : {}),
    },
    databaseHooks: {
        session: {
            create: {
                // A browser this account hasn't used before → security email.
                after: async (session) => {
                    void noteSignInDevice(session.userId, session.userAgent, session.ipAddress);
                },
            },
        },
    },
    user: {
        additionalFields: {
            // Platform-level role (not a tenant/organization role). Never
            // client-settable — `input: false` means signUp/updateUser can't
            // touch it, so the database column is the only source of truth.
            platformRole: {
                type: ["USER", "SUPER_ADMIN"],
                input: false,
                defaultValue: "USER",
            },
        },
    },
    verification: {
        // Redis (secondaryStorage) already holds verification values; keeping
        // them out of Postgres too avoids a second copy of short-lived OTP data.
        storeInDatabase: false,
        storeIdentifier: "hashed",
    },
    emailAndPassword: {
        enabled: true,
        requireEmailVerification: true,
        minPasswordLength: 8,
    },
    emailVerification: {
        // Without this, verifying the OTP does not create a session — the user
        // would have to sign in again right after verifying their email.
        autoSignInAfterVerification: true,
    },
    hooks: {
        // Lockout bookkeeping: count wrong passwords, clear them on success.
        after: createAuthMiddleware(async (ctx) => {
            if (ctx.path !== "/sign-in/email") return;
            const email = ctx.body?.email;
            if (typeof email !== "string") return;
            if (ctx.context.newSession) await clearFailedSignIns(email);
            else if (ctx.context.returned instanceof APIError && ctx.context.returned.status === "UNAUTHORIZED") {
                await recordFailedSignIn(email);
            }
        }),
        // Guards only the dedicated password-reset OTP request endpoint — a
        // distinct path from signup-verification / sign-in / invitation OTP
        // sends, so this can never affect those flows. Better Auth's own
        // enumeration-safe behavior (always `{ success: true }`) is
        // untouched; this only rejects *before* that handler runs once the
        // per-email daily allowance is exhausted.
        before: createAuthMiddleware(async (ctx) => {
            if (ctx.path === "/sign-in/email") {
                const email = ctx.body?.email;
                if (typeof email !== "string") return;
                const seconds = await lockedForSeconds(email);
                if (seconds > 0) {
                    throw new APIError("TOO_MANY_REQUESTS", {
                        message: `Too many wrong passwords. Try again in ${Math.ceil(seconds / 60)} minute${seconds > 60 ? "s" : ""}, or reset your password.`,
                        code: "SIGN_IN_LOCKED",
                        retryAfterSeconds: seconds,
                    });
                }
                return;
            }
            if (ctx.path !== "/email-otp/request-password-reset") return;
            const email = ctx.body?.email;
            if (typeof email !== "string") return;

            const { allowed, status } = await consumePasswordResetOtpAttempt(email);
            if (!allowed) {
                throw new APIError("TOO_MANY_REQUESTS", {
                    message: `You've used all ${status.limit} password reset codes for today.`,
                    code: "PASSWORD_RESET_OTP_RATE_LIMITED",
                    limit: status.limit,
                    used: status.used,
                    remaining: status.remaining,
                    retryAt: status.retryAt,
                    timezone: status.timezone,
                });
            }
        }),
    },
    plugins: [
        ...captchaPlugins,
        emailOTP({
            otpLength: 6,
            expiresIn: 300,
            allowedAttempts: 3,
            sendVerificationOnSignUp: true,
            overrideDefaultEmailVerification: true,
            storeOTP: "hashed",
            async sendVerificationOTP({ email, otp, type }) {
                await sendMail({
                    to: email,
                    subject: OTP_EMAIL_SUBJECT[type] ?? "Your Orion verification code",
                    html: otpEmailHtml(otp),
                });
            },
        }),
    ],
});
