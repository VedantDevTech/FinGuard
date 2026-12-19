import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  // Isolate dev cache from production standalone output to prevent manifest collisions on Windows
  distDir: isDev ? ".next-dev" : ".next",
  output: isDev ? undefined : "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
};

export default nextConfig;
