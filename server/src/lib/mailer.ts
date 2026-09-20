import nodemailer from "nodemailer";
import { env } from "../config/env.js";

const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: env.MAILER_EMAIL, pass: env.MAILER_PASSWORD },
});

interface SendMailInput {
    to: string;
    subject: string;
    html: string;
}

export function sendMail({ to, subject, html }: SendMailInput): Promise<unknown> {
    return transporter.sendMail({ from: env.MAILER_EMAIL, to, subject, html });
}
