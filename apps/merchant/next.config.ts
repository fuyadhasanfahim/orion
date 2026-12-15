import path from "node:path";
import type { NextConfig } from "next";
import { createNextConfig } from "@orion/shared/next-config";
import { adminUrl } from "@orion/shared/app-urls";

const nextConfig: NextConfig = {
  ...createNextConfig(path.resolve(__dirname, "../..")),
  async redirects() {
    return [
      { source: "/admin/:path*", destination: adminUrl("/admin/:path*"), permanent: false },
      { source: "/platform/:path*", destination: adminUrl("/admin/:path*"), permanent: false },
    ];
  },
};

export default nextConfig;
