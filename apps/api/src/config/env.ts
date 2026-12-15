import { z } from "zod";

const envSchema = z.object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(5000),
    DATABASE_URL: z.url(),
    CORS_ORIGIN: z.url().optional(),
    REDIS_URL: z.url(),
    BETTER_AUTH_URL: z.url(),
    BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),
    MAILER_EMAIL: z.email().optional(),
    MAILER_PASSWORD: z.string().min(1).optional(),
    FRONTEND_URL: z.url(),
    ADMIN_FRONTEND_URL: z.url().default("http://localhost:3001"),
    // Shared parent domain when the API and web apps use separate subdomains.
    AUTH_COOKIE_DOMAIN: z.string().min(1).optional(),
    // Express "trust proxy": hop count ("1"), "true"/"false", or a subnet list
    // ("loopback", "10.0.0.0/8"). Default trusts only a proxy on the same host.
    TRUST_PROXY: z
        .string()
        .default("loopback")
        .transform((v) => (v === "true" ? true : v === "false" ? false : /^\d+$/.test(v) ? Number(v) : v)),
    // Comma-separated headers Better Auth reads the client IP from, in order.
    // Empty = its default (x-forwarded-for).
    AUTH_IP_HEADERS: z
        .string()
        .default("")
        .transform((v) => v.split(",").map((h) => h.trim().toLowerCase()).filter(Boolean)),
    // Cloudflare Turnstile (bot check on sign-up / password reset). Optional.
    TURNSTILE_SECRET_KEY: z.string().min(1).optional(),
    // Error monitoring (sentry.io). Optional.
    SENTRY_DSN: z.url().optional(),
    // Outgoing mail. Any SMTP server (your domain's mail, Brevo, Zoho, SES…);
    // without SMTP_HOST it falls back to Gmail with MAILER_EMAIL/PASSWORD.
    SMTP_HOST: z.string().min(1).optional(),
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    SMTP_SECURE: z
        .enum(["true", "false"])
        .default("false")
        .transform((v) => v === "true"),
    SMTP_USER: z.string().min(1).optional(),
    SMTP_PASSWORD: z.string().min(1).optional(),
    // "Orion <no-reply@yourdomain.com>"; defaults to MAILER_EMAIL / SMTP_USER.
    MAIL_FROM: z.string().min(3).optional(),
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

const parsed = envSchema
    .refine((e) => e.SMTP_HOST || (e.MAILER_EMAIL && e.MAILER_PASSWORD), {
        message: "Set SMTP_HOST (+ SMTP_USER/SMTP_PASSWORD) or MAILER_EMAIL and MAILER_PASSWORD for Gmail",
        path: ["SMTP_HOST"],
    })
    .safeParse(process.env);

if (!parsed.success) {
    const issues = parsed.error.issues
        .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
        .join("\n");
    console.error(`Invalid environment variables:\n${issues}`);
    process.exit(1);
}

export const env = parsed.data;
export const frontendOrigins = [...new Set(
    [env.CORS_ORIGIN ?? env.FRONTEND_URL, env.ADMIN_FRONTEND_URL].map((url) => new URL(url).origin),
)];
export type Env = typeof env;
