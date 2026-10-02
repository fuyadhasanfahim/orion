import { z } from "zod";

const envSchema = z.object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(5000),
    DATABASE_URL: z.url(),
    CORS_ORIGIN: z.url().optional(),
    REDIS_URL: z.url(),
    BETTER_AUTH_URL: z.url(),
    BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),
    MAILER_EMAIL: z.email(),
    MAILER_PASSWORD: z.string().min(1),
    FRONTEND_URL: z.url(),
    INVITATION_TOKEN_TTL_HOURS: z.coerce.number().int().positive().default(48),
    // SMS gateway (optional). A GET to SMS_API_URL with api_key, senderid,
    // number and message query params — the shape Bangladeshi bulk-SMS
    // providers (e.g. BulkSMSBD) use. Unset = SMS is skipped.
    SMS_API_URL: z.url().optional(),
    SMS_API_KEY: z.string().min(1).optional(),
    SMS_SENDER_ID: z.string().min(1).optional(),
    // Only consumed by prisma/seed.ts — optional so the app itself never
    // requires a dev-only credential to boot.
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
    const issues = parsed.error.issues
        .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
        .join("\n");
    console.error(`Invalid environment variables:\n${issues}`);
    process.exit(1);
}

export const env = parsed.data;
export type Env = typeof env;
