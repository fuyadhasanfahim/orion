"use client";

import * as React from "react";

// Cloudflare Turnstile bot check. Renders nothing (and `onToken("")` is never
// needed) unless NEXT_PUBLIC_TURNSTILE_SITE_KEY is set — the server only
// demands a token when its TURNSTILE_SECRET_KEY is set, so set both or neither.

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, options: Record<string, unknown>) => string;
      reset: (id?: string) => void;
      remove: (id: string) => void;
    };
  }
}

export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

let scriptPromise: Promise<void> | null = null;
function loadScript(): Promise<void> {
  scriptPromise ??= new Promise((resolve, reject) => {
    const el = document.createElement("script");
    el.src = SCRIPT_SRC;
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => {
      scriptPromise = null;
      reject(new Error("Couldn't load the bot check"));
    };
    document.head.appendChild(el);
  });
  return scriptPromise;
}

/** Header Better Auth's captcha plugin reads. */
export function captchaHeaders(token: string): Record<string, string> | undefined {
  return token ? { "x-captcha-response": token } : undefined;
}

/**
 * Tokens are single-use: after each submit, change the `key` you render this
 * with (and clear your token) to get a fresh challenge.
 */
export function Turnstile({ onToken, action }: { onToken: (token: string) => void; action?: string }) {
  const container = React.useRef<HTMLDivElement>(null);
  const widgetId = React.useRef<string | null>(null);
  const callback = React.useRef(onToken);
  React.useEffect(() => {
    callback.current = onToken;
  }, [onToken]);

  React.useEffect(() => {
    if (!TURNSTILE_SITE_KEY) return;
    let cancelled = false;
    loadScript()
      .then(() => {
        if (cancelled || !container.current || !window.turnstile) return;
        widgetId.current = window.turnstile.render(container.current, {
          sitekey: TURNSTILE_SITE_KEY,
          action,
          theme: "auto",
          callback: (token: string) => callback.current(token),
          "expired-callback": () => callback.current(""),
          "error-callback": () => callback.current(""),
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      if (widgetId.current) window.turnstile?.remove(widgetId.current);
      widgetId.current = null;
    };
  }, [action]);

  if (!TURNSTILE_SITE_KEY) return null;
  return <div ref={container} className="min-h-[65px]" />;
}
