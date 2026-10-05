import * as Sentry from "@sentry/node";
import { env } from "./config/env.js";

// Error monitoring. Imported first by server.ts so Sentry can hook Node
// before anything else loads. Off unless SENTRY_DSN is set. Guest data must
// not leave the server: no request/response bodies, cookies, headers or
// user details are sent — just the stack trace and route.
if (env.SENTRY_DSN) {
    Sentry.init({
        dsn: env.SENTRY_DSN,
        environment: env.NODE_ENV,
        dataCollection: {
            userInfo: false,
            cookies: false,
            httpHeaders: false,
            httpBodies: [],
            urlQueryParams: false,
        },
        tracesSampleRate: 0,
    });
}

export { Sentry };
