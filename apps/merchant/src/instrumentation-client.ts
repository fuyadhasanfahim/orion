import * as Sentry from "@sentry/nextjs";

// Browser error monitoring — off unless NEXT_PUBLIC_SENTRY_DSN is set. No
// session replay, no cookies/headers/bodies/user details: guest data stays
// in Orion.
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV,
    tracesSampleRate: 0,
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
  });
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
