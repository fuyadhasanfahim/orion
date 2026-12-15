import { env } from "../config/env.js";

export type DeliveryResult = "sent" | "skipped" | "failed";

export function smsConfigured(): boolean {
    return Boolean(env.SMS_API_URL && env.SMS_API_KEY);
}

/**
 * Sends one SMS through the configured HTTP gateway. `to` is the canonical
 * +8801XXXXXXXXX form; gateways want 8801XXXXXXXXX. Throws on a non-2xx
 * reply — callers decide whether that matters.
 */
export async function sendSms(to: string, message: string): Promise<void> {
    if (!smsConfigured()) throw new Error("SMS gateway is not configured");
    const url = new URL(env.SMS_API_URL!);
    url.searchParams.set("api_key", env.SMS_API_KEY!);
    if (env.SMS_SENDER_ID) url.searchParams.set("senderid", env.SMS_SENDER_ID);
    url.searchParams.set("number", to.replace(/^\+/, ""));
    url.searchParams.set("message", message);
    url.searchParams.set("type", "text");
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`SMS gateway answered ${res.status}`);
}
