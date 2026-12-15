import nodemailer from "nodemailer";
import { env } from "../config/env.js";
import { AppError } from "../core/errors.js";
import { logger } from "../core/logger.js";

const transporter =
    env.NODE_ENV !== "test" && env.EMAIL_DELIVERY_ENABLED && env.SMTP_HOST
        ? nodemailer.createTransport({
              host: env.SMTP_HOST,
              port: env.SMTP_PORT,
              secure: env.SMTP_SECURE,
              auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
              pool: true,
              maxConnections: 3,
          })
        : null;

interface SendMailInput {
    to: string;
    subject: string;
    html: string;
}

/** Plain-text twin of the HTML body, for clients (and spam filters) that want one. */
export function htmlToText(html: string): string {
    return html
        .replace(/<style[\s\S]*?<\/style>/gi, "")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/(p|h\d|div|tr|li)>/gi, "\n")
        .replace(/<[^>]+>/g, "")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}

export async function sendMail({ to, subject, html }: SendMailInput): Promise<void> {
    if (env.NODE_ENV === "test") return;
    if (!env.EMAIL_DELIVERY_ENABLED) {
        throw new AppError(503, "Email delivery is unavailable", true, "EMAIL_DELIVERY_DISABLED");
    }

    const text = htmlToText(html);
    if (!transporter) {
        logger.info({ to, subject, text }, "Development email");
        return;
    }

    await transporter.sendMail({
        from: env.MAIL_FROM ?? env.SMTP_USER ?? "Orion <no-reply@localhost>",
        to,
        subject,
        html,
        text,
    });
}
