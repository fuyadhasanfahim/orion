import nodemailer from "nodemailer";
import { env } from "../config/env.js";

// One pooled SMTP connection for all outgoing mail. Any SMTP provider works
// (set SMTP_*); without it, Gmail with an app password (MAILER_*), which is
// fine for development but limited to ~500 mails/day and lands in spam more.
// NODE_ENV=test (CI, the e2e checks) renders mail but never sends it.
const transporter =
    env.NODE_ENV === "test"
        ? nodemailer.createTransport({ jsonTransport: true })
        : env.SMTP_HOST
          ? nodemailer.createTransport({
                host: env.SMTP_HOST,
                port: env.SMTP_PORT,
                secure: env.SMTP_SECURE,
                auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
                pool: true,
                maxConnections: 3,
            })
          : nodemailer.createTransport({
                service: "gmail",
                auth: { user: env.MAILER_EMAIL, pass: env.MAILER_PASSWORD },
                pool: true,
                maxConnections: 3,
            });

const FROM = env.MAIL_FROM ?? env.SMTP_USER ?? env.MAILER_EMAIL ?? "Orion <no-reply@localhost>";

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

export function sendMail({ to, subject, html }: SendMailInput): Promise<unknown> {
    return transporter.sendMail({ from: FROM, to, subject, html, text: htmlToText(html) });
}
