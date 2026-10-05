"use client";

import * as React from "react";
import * as Sentry from "@sentry/nextjs";

// Last-resort boundary for errors in the root layout. Reports to Sentry (when
// configured) and offers a retry; renders its own document by design.
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  React.useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0 }}>
        <div style={{ textAlign: "center", padding: 24 }}>
          <title>Something went wrong — Orion</title>
          <h1 style={{ fontSize: 20, marginBottom: 8 }}>Something went wrong</h1>
          <p style={{ color: "#6b7280", marginBottom: 16 }}>
            The error was reported{error.digest ? ` (ref ${error.digest})` : ""}. Please try again.
          </p>
          <button
            onClick={() => retry()}
            style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid #d1d5db", background: "#111827", color: "#fff" }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
