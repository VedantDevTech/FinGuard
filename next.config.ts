import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  // Isolate dev cache from production standalone output to prevent manifest collisions on Windows
  distDir: isDev ? ".next-dev" : ".next",
  output: isDev ? undefined : "standalone",
  // Ensure Node 22+ `module-sync` ESM files in lru-cache (used by firebase-admin) are included in standalone output
  outputFileTracingIncludes: {
    "/api/**/*": ["./node_modules/lru-cache/dist/**/*"],
  },
  reactStrictMode: true,
  poweredByHeader: false,
};

export default nextConfig;
