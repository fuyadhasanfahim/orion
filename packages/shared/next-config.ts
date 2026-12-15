import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

// Third parties the browser may talk to. Headers are computed at build time,
// so these env vars must be present when `next build` runs (Docker build args).
const TURNSTILE = "https://challenges.cloudflare.com";
function originOf(url: string | undefined): string {
  try {
    return url ? new URL(url).origin : "";
  } catch {
    return "";
  }
}
const sentryOrigin = originOf(process.env.NEXT_PUBLIC_SENTRY_DSN);

// ponytail: 'unsafe-inline' scripts because Next's inline bootstrap needs a
// nonce otherwise; switch to a nonce-based CSP in proxy.ts to drop it.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} ${TURNSTILE}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self' ${originOf(process.env.NEXT_PUBLIC_API_URL)} ${sentryOrigin}`.replace(/\s+/g, " ").trim(),
  `frame-src ${TURNSTILE}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
];

export function createNextConfig(outputFileTracingRoot: string) {
  const apiProxyOrigin = originOf(process.env.API_PROXY_URL);
  return {
    outputFileTracingRoot,
    transpilePackages: ["@orion/shared", "@orion/ui"],
    reactCompiler: true,
    // Self-contained server bundle for the Docker image (see Dockerfile).
    ...(process.env.NEXT_OUTPUT_STANDALONE === "1" ? { output: "standalone" as const } : {}),
    poweredByHeader: false,
    async headers() {
      return [{ source: "/:path*", headers: securityHeaders }];
    },
    ...(apiProxyOrigin
      ? {
          async rewrites() {
            return [{ source: "/api/:path*", destination: `${apiProxyOrigin}/api/:path*` }];
          },
        }
      : {}),
  } satisfies NextConfig;
}
