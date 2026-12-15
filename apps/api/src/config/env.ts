import { z } from "zod";

const httpOrigin = z
    .url({ protocol: /^https?$/ })
    .transform((value) => new URL(value))
    .refine(
        (url) =>
            url.pathname === "/" &&
            !url.search &&
            !url.hash &&
            !url.username &&
            !url.password &&
            !url.hostname.includes("*"),
        "Use a concrete HTTP(S) origin without a path, query, fragment, or credentials",
    )
    .transform((url) => url.origin);

const envSchema = z.object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(5000),
    DATABASE_URL: z.url(),
    CORS_ORIGIN: z
        .string()
        .transform((value) =>
            value
                .split(",")
                .map((origin) => origin.trim())
                .filter(Boolean),
        )
        .pipe(z.array(httpOrigin).min(1, "Set at least one allowed origin"))
        .transform((origins) => [...new Set(origins)]),
    REDIS_URL: z.url(),
    BETTER_AUTH_URL: z.url(),
    BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),
    FRONTEND_URL: z.url(),
    ADMIN_FRONTEND_URL: z.url().default("http://localhost:3001"),
    AUTH_COOKIE_DOMAIN: z.string().min(1).optional(),
    TRUST_PROXY: z
        .string()
        .default("loopback")
        .transform((v) => (v === "true" ? true : v === "false" ? false : /^\d+$/.test(v) ? Number(v) : v)),
    AUTH_IP_HEADERS: z
        .string()
        .default("")
        .transform((v) => v.split(",").map((h) => h.trim().toLowerCase()).filter(Boolean)),
    TURNSTILE_SECRET_KEY: z.string().min(1).optional(),
    SENTRY_DSN: z.url().optional(),
    // Nodemailer
    EMAIL_DELIVERY_ENABLED: z
        .enum(["true", "false"])
        .default("true")
        .transform((value) => value === "true"),
    SMTP_HOST: z.string().trim().min(1).optional(),
    SMTP_PORT: z.coerce.number().int().min(1).max(65_535).optional(),
    SMTP_SECURE: z
        .enum(["true", "false"])
        .transform((value) => value === "true")
        .optional(),
    SMTP_USER: z.string().trim().min(1).optional(),
    SMTP_PASSWORD: z.string().min(1).optional(),
    MAIL_FROM: z.string().trim().min(3).optional(),
    INVITATION_TOKEN_TTL_HOURS: z.coerce.number().int().positive().default(48),
    // SMS
    SMS_API_URL: z.url().optional(),
    SMS_API_KEY: z.string().min(1).optional(),
    SMS_SENDER_ID: z.string().min(1).optional(),
});

const parsed = envSchema
    .superRefine((config, ctx) => {
        if (!config.EMAIL_DELIVERY_ENABLED) return;
        if (config.NODE_ENV === "production" && !config.SMTP_HOST) {
            ctx.addIssue({
                code: "custom",
                path: ["SMTP_HOST"],
                message: "Required in production when email delivery is enabled",
            });
        }
        if (config.SMTP_USER && !config.SMTP_PASSWORD) {
            ctx.addIssue({
                code: "custom",
                path: ["SMTP_PASSWORD"],
                message: "Required when SMTP_USER is set",
            });
        }
        if (config.SMTP_PASSWORD && !config.SMTP_USER) {
            ctx.addIssue({
                code: "custom",
                path: ["SMTP_USER"],
                message: "Required when SMTP_PASSWORD is set",
            });
        }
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
export type Env = typeof env;
