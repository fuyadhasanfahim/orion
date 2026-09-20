import { betterAuth } from "better-auth";
import { emailOTP } from "better-auth/plugins";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { env } from "../config/env.js";
import { prisma } from "./prisma.js";
import { redisSecondaryStorage } from "./redis.js";
import { sendMail } from "./mailer.js";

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
    plugins: [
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
