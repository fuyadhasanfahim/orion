import { betterAuth } from "better-auth";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { env } from "../config/env.js";
import { prisma } from "./prisma.js";
import { redisSecondaryStorage } from "./redis.js";

export const auth = betterAuth({
    database: prismaAdapter(prisma, { provider: "postgresql" }),
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    trustedOrigins: env.CORS_ORIGIN ? [env.CORS_ORIGIN] : [],
    secondaryStorage: redisSecondaryStorage,
    verification: {
        // Redis (secondaryStorage) already holds verification values; keeping
        // them out of Postgres too avoids a second copy of short-lived OTP data.
        storeInDatabase: false,
        storeIdentifier: "hashed",
    },
});
