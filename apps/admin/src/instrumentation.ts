import * as Sentry from "@sentry/nextjs";

// Server-side (Node and edge) error monitoring for the dashboard; same
// privacy settings as instrumentation-client.ts. Off without a DSN.
export function register() {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV,
    tracesSampleRate: 0,
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
  });
}

export const onRequestError = Sentry.captureRequestError;
