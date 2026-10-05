import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

// ponytail: 'unsafe-inline' scripts because Next's inline bootstrap needs a
// nonce otherwise; switch to a nonce-based CSP in proxy.ts to drop it.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self' ${process.env.NEXT_PUBLIC_API_URL ?? ""}`.trim(),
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

const nextConfig: NextConfig = {
  reactCompiler: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async redirects() {
    // The Super Admin surface moved from /platform to /admin (Step 4C).
    // Keep old links and bookmarks working; /admin is now canonical.
    return [
      { source: "/platform", destination: "/admin", permanent: true },
      { source: "/platform/:path*", destination: "/admin/:path*", permanent: true },
    ];
  },
};

export default nextConfig;
