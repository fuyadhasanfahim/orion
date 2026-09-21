import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,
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
